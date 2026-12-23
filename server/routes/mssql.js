import crypto from 'node:crypto';
import { Router } from 'express';
import { openCustomConnection, sql } from '../db/pool.js';
import { requireAuth } from '../middleware/authMiddleware.js';

const router = Router();
router.use(requireAuth);

const SYSTEM_DATABASES = new Set(['master', 'tempdb', 'model', 'msdb']);
const SAFE_IDENTIFIER_RE = /^[A-Za-z_][A-Za-z0-9_$-]{0,127}$/;

function escapeBracket(identifier) {
  return `[${String(identifier).replace(/\]/g, ']]')}]`;
}

function createHttpError(statusCode, message) {
  const err = new Error(message);
  err.statusCode = statusCode;
  return err;
}

function normalizeConnection(raw = {}) {
  return {
    server: String(raw?.server || process.env.DB_SERVER || 'localhost').trim() || 'localhost',
    authType: raw?.authType === 'sql' ? 'sql' : 'windows',
    user: String(raw?.user || ''),
    password: String(raw?.password || ''),
    port: Number(raw?.port) || 1433,
  };
}

async function resolveVerifiedDatabase(connPool, requestedDb) {
  const dbName = String(requestedDb || '').trim();
  if (!dbName) {
    throw createHttpError(400, 'Veritabanı adı zorunludur.');
  }

  const res = await connPool
    .request()
    .input('dbName', sql.NVarChar(128), dbName)
    .query('SELECT name FROM sys.databases WHERE state = 0 AND name = @dbName');

  if (res.recordset.length === 0) {
    throw createHttpError(404, `"${dbName}" veritabanı bulunamadı veya erişilebilir değil.`);
  }

  return res.recordset[0].name;
}

async function withMasterConnection(conn, handler) {
  let masterPool = null;
  try {
    masterPool = await openCustomConnection({ ...conn, database: 'master' });
    return await handler(masterPool);
  } finally {
    if (masterPool) await masterPool.close().catch(() => {});
  }
}

async function withVerifiedDatabase(conn, requestedDb, handler) {
  let masterPool = null;
  let dbPool = null;
  try {
    masterPool = await openCustomConnection({ ...conn, database: 'master' });
    const dbName = await resolveVerifiedDatabase(masterPool, requestedDb);
    await masterPool.close();
    masterPool = null;

    dbPool = await openCustomConnection({ ...conn, database: dbName });
    return await handler(dbPool, dbName);
  } finally {
    if (masterPool) await masterPool.close().catch(() => {});
    if (dbPool) await dbPool.close().catch(() => {});
  }
}

async function verifyTableExists(dbPool, schemaName, tableName) {
  const res = await dbPool
    .request()
    .input('schemaName', sql.NVarChar(128), schemaName)
    .input('tableName', sql.NVarChar(128), tableName)
    .query(
      `SELECT s.name AS schema_name, t.name AS table_name, t.object_id
       FROM sys.tables t
       INNER JOIN sys.schemas s ON s.schema_id = t.schema_id
       WHERE t.is_ms_shipped = 0 AND s.name = @schemaName AND t.name = @tableName`
    );

  if (res.recordset.length === 0) {
    throw createHttpError(404, `"${schemaName}.${tableName}" tablosu bulunamadı.`);
  }

  return res.recordset[0];
}

async function fetchTableColumnsWithPk(dbPool, objectId) {
  const colsRes = await dbPool
    .request()
    .input('objectId', sql.Int, objectId)
    .query(
      `SELECT
         c.name AS column_name,
         tp.name AS data_type,
         c.max_length,
         c.is_nullable,
         c.is_identity,
         c.is_computed,
         CASE WHEN c.default_object_id > 0 THEN 1 ELSE 0 END AS has_default,
         CASE WHEN EXISTS (
           SELECT 1
           FROM sys.index_columns ic
           INNER JOIN sys.indexes i ON i.object_id = ic.object_id AND i.index_id = ic.index_id
           WHERE ic.object_id = c.object_id AND ic.column_id = c.column_id AND i.is_primary_key = 1
         ) THEN 1 ELSE 0 END AS is_pk
       FROM sys.columns c
       INNER JOIN sys.types tp ON tp.user_type_id = c.user_type_id
       WHERE c.object_id = @objectId
       ORDER BY c.column_id ASC`
    );

  return colsRes.recordset;
}

function mapSqlServerTypeToRelata(row) {
  const raw = String(row.data_type || '').toLowerCase();
  const maxLen = Number(row.max_length);
  const precision = Number(row.precision);
  const scale = Number(row.scale);

  if (raw === 'uniqueidentifier') return { type: 'UUID', typeParam: '' };
  if (raw === 'bigint') return { type: 'BIGINT', typeParam: '' };
  if (raw === 'int' || raw === 'smallint' || raw === 'tinyint') {
    return { type: 'INT', typeParam: '' };
  }
  if (raw === 'bit') return { type: 'BOOLEAN', typeParam: '' };
  if (
    raw === 'datetime' ||
    raw === 'datetime2' ||
    raw === 'smalldatetime' ||
    raw === 'date' ||
    raw === 'datetimeoffset'
  ) {
    return { type: 'TIMESTAMP', typeParam: '' };
  }
  if (raw === 'decimal' || raw === 'numeric') {
    return { type: 'DECIMAL', typeParam: `${precision || 10},${scale ?? 2}` };
  }
  if (raw === 'money' || raw === 'smallmoney' || raw === 'float' || raw === 'real') {
    return { type: 'DECIMAL', typeParam: '10,2' };
  }
  if (raw === 'text' || raw === 'ntext') return { type: 'TEXT', typeParam: '' };
  if (raw === 'nvarchar' || raw === 'nchar') {
    if (maxLen === -1) return { type: 'TEXT', typeParam: '' };
    return { type: 'VARCHAR', typeParam: String(Math.max(1, Math.floor(maxLen / 2))) };
  }
  if (raw === 'varchar' || raw === 'char') {
    if (maxLen === -1) return { type: 'TEXT', typeParam: '' };
    return { type: 'VARCHAR', typeParam: String(Math.max(1, maxLen)) };
  }
  return { type: 'VARCHAR', typeParam: '255' };
}

function cleanDefaultDefinition(def) {
  if (!def) return '';
  let text = String(def).trim();
  while (text.startsWith('(') && text.endsWith(')')) {
    const inner = text.slice(1, -1).trim();
    if (!inner) break;
    text = inner;
  }
  return text;
}

function mapFkAction(desc) {
  const upper = String(desc || 'NO_ACTION').toUpperCase();
  if (upper === 'CASCADE') return 'CASCADE';
  if (upper === 'SET_NULL') return 'SET NULL';
  return 'NO ACTION';
}

function mapTsqlAction(action) {
  const upper = String(action || 'NO ACTION').toUpperCase().trim();
  if (upper === 'CASCADE' || upper === 'SET NULL' || upper === 'SET DEFAULT') {
    return upper;
  }
  return 'NO ACTION';
}

function parseValueForSqlType(rawVal, rawType) {
  const t = String(rawType || '').toLowerCase();
  if (rawVal === '' || rawVal === null || rawVal === undefined) return null;

  if (t === 'bit') {
    const str = String(rawVal).trim().toLowerCase();
    return str === '1' || str === 'true' || str === 'evet';
  }
  if (t === 'int' || t === 'smallint' || t === 'tinyint' || t === 'bigint') {
    const num = Number(rawVal);
    if (!Number.isInteger(num)) {
      throw new Error(`"${rawVal}" değeri tam sayı olmalıdır.`);
    }
    return num;
  }
  if (t === 'decimal' || t === 'numeric' || t === 'float' || t === 'real' || t === 'money') {
    const num = Number(String(rawVal).replace(',', '.'));
    if (Number.isNaN(num)) {
      throw new Error(`"${rawVal}" değeri geçerli bir sayı olmalıdır.`);
    }
    return num;
  }
  if (
    t === 'datetime' ||
    t === 'datetime2' ||
    t === 'smalldatetime' ||
    t === 'date' ||
    t === 'datetimeoffset'
  ) {
    const text = String(rawVal).trim();
    if (/^\d{4}-\d{2}-\d{2}(?:[T\s].*)?$/.test(text)) {
      const parsedDate = new Date(text);
      if (!Number.isNaN(parsedDate.getTime())) {
        return parsedDate;
      }
    }
    throw new Error(`"${rawVal}" geçerli bir tarih/saat değeri olmalıdır (YYYY-AA-GG).`);
  }
  return String(rawVal);
}

function bindPrimaryKeyWhereClause(request, pkCols, pkValues) {
  if (pkCols.length === 0) {
    throw createHttpError(
      400,
      'Bu tabloda Primary Key tanımlı olmadığı için satır bazlı güncelleme/silme yapılamaz.'
    );
  }

  const conditions = [];
  pkCols.forEach((col, index) => {
    const rawKey = pkValues?.[col.column_name];
    if (rawKey === undefined || rawKey === null || rawKey === '') {
      throw createHttpError(400, `"${col.column_name}" Primary Key değeri eksik.`);
    }
    let parsedKey;
    try {
      parsedKey = parseValueForSqlType(rawKey, col.data_type);
    } catch (parseErr) {
      throw createHttpError(400, `${col.column_name}: ${parseErr.message}`);
    }
    const paramName = `pk${index}`;
    request.input(paramName, parsedKey);
    conditions.push(`${escapeBracket(col.column_name)} = @${paramName}`);
  });

  return conditions.join(' AND ');
}

function mapRelataColumnTypeToTsql(col) {
  const rawType = String(col?.type || 'VARCHAR').toUpperCase().trim();
  const param = String(col?.typeParam || '').trim();

  if (rawType === 'UUID') return 'UNIQUEIDENTIFIER';
  if (rawType === 'BIGINT') return 'BIGINT';
  if (rawType === 'INT') return 'INT';
  if (rawType === 'BOOLEAN') return 'BIT';
  if (rawType === 'TIMESTAMP') return 'DATETIME2';
  if (rawType === 'TEXT' || rawType === 'JSONB') return 'NVARCHAR(MAX)';
  if (rawType === 'DECIMAL') {
    const match = param.match(/^(\d+)(?:\s*,\s*(\d+))?$/);
    if (!match) return 'DECIMAL(10,2)';
    const precision = Math.min(38, Math.max(1, Number(match[1])));
    const scale = Math.min(precision, Math.max(0, Number(match[2] ?? 0)));
    return `DECIMAL(${precision},${scale})`;
  }
  if (rawType === 'VARCHAR') {
    if (param.toUpperCase() === 'MAX') return 'NVARCHAR(MAX)';
    const len = Number(param || 255);
    if (!Number.isFinite(len) || len > 4000) return 'NVARCHAR(MAX)';
    return `NVARCHAR(${Math.max(1, Math.floor(len))})`;
  }
  return 'NVARCHAR(255)';
}

function sanitizeTsqlDefault(col) {
  const raw = String(col?.defaultValue || '').trim();
  if (!raw) return '';

  if (/^(?:now\(\)|current_timestamp|sysutcdatetime\(\))$/i.test(raw)) return 'SYSUTCDATETIME()';
  if (/^getutcdate\(\)$/i.test(raw)) return 'GETUTCDATETIME()';
  if (/^getdate\(\)$/i.test(raw)) return 'GETDATE()';
  if (/^newid\(\)$/i.test(raw)) return 'NEWID()';
  if (/^newsequentialid\(\)$/i.test(raw)) return 'NEWSEQUENTIALID()';
  if (/^true$/i.test(raw)) return '1';
  if (/^false$/i.test(raw)) return '0';
  if (/^-?\d+(?:\.\d+)?$/.test(raw)) return raw;
  if (/^(?:N)?'[^';]*'$/.test(raw)) return raw;

  throw createHttpError(
    400,
    `"${col.name}" kolonunun varsayılan değeri ("${raw}") T-SQL için güvenli değil.`
  );
}

function splitSchemaAndTable(table) {
  const explicitSchema = String(table?.schemaName || '').trim();
  const explicitRaw = String(table?.rawTableName || '').trim();
  if (explicitSchema && explicitRaw) {
    return { schemaName: explicitSchema, tableName: explicitRaw };
  }

  const rawName = String(table?.name || '').trim();
  const dotIdx = rawName.indexOf('.');
  if (dotIdx > 0 && dotIdx < rawName.length - 1) {
    return {
      schemaName: rawName.slice(0, dotIdx).trim(),
      tableName: rawName.slice(dotIdx + 1).trim(),
    };
  }
  return { schemaName: 'dbo', tableName: rawName };
}

function buildTsqlColumnClause(col, isSinglePk, forceNullableForAlter = false) {
  const colName = String(col?.name || '').trim();
  if (!colName || colName.length > 128) {
    throw createHttpError(400, 'Geçersiz veya boş kolon adı.');
  }

  const sqlType = mapRelataColumnTypeToTsql(col);
  const parts = [escapeBracket(colName), sqlType];
  const rawType = String(col?.type || '').toUpperCase();
  const isIdentity = Boolean(col?.isAutoIncrement && (rawType === 'INT' || rawType === 'BIGINT'));

  if (isIdentity) {
    parts.push('IDENTITY(1,1)');
  }

  const defaultExpr = isIdentity ? '' : sanitizeTsqlDefault(col);
  if (forceNullableForAlter && !defaultExpr && !isIdentity) {
    parts.push('NULL');
  } else if (col.isNotNull || col.isPk) {
    parts.push('NOT NULL');
  } else {
    parts.push('NULL');
  }

  if (isSinglePk && col.isPk && !forceNullableForAlter) {
    parts.push('PRIMARY KEY');
  }
  if (col.isUnique && !col.isPk) {
    parts.push('UNIQUE');
  }
  if (defaultExpr) {
    parts.push(`DEFAULT ${defaultExpr}`);
  }

  return parts.join(' ');
}

function sortTablesByFkDependencies(tables, relations) {
  const tableMap = new Map(tables.map((t) => [t.id, t]));
  const dependencies = new Map(tables.map((t) => [t.id, new Set()]));
  const dependents = new Map(tables.map((t) => [t.id, new Set()]));

  for (const rel of relations) {
    if (rel.cardinality === 'N:M') continue;
    if (rel.sourceTableId === rel.targetTableId) continue;
    if (!tableMap.has(rel.sourceTableId) || !tableMap.has(rel.targetTableId)) continue;
    dependencies.get(rel.sourceTableId).add(rel.targetTableId);
    dependents.get(rel.targetTableId).add(rel.sourceTableId);
  }

  const inDegree = new Map();
  const queue = [];
  for (const t of tables) {
    const deg = dependencies.get(t.id).size;
    inDegree.set(t.id, deg);
    if (deg === 0) queue.push(t);
  }

  const ordered = [];
  const placed = new Set();
  while (queue.length > 0) {
    const current = queue.shift();
    ordered.push(current);
    placed.add(current.id);
    for (const childId of dependents.get(current.id)) {
      const next = (inDegree.get(childId) || 0) - 1;
      inDegree.set(childId, next);
      if (next === 0) {
        const child = tableMap.get(childId);
        if (child) queue.push(child);
      }
    }
  }

  for (const t of tables) {
    if (!placed.has(t.id)) {
      ordered.push(t);
    }
  }

  return ordered;
}

function handleRouteError(res, next, error, fallbackPrefix) {
  if (error.statusCode) {
    return res.status(error.statusCode).json({ ok: false, message: error.message });
  }
  if (error.number) {
    if (error.number === 547 && fallbackPrefix === 'Veri silme') {
      return res.status(400).json({
        ok: false,
        message: 'Bu kayıt başka bir tabloyla (Foreign Key) ilişkili olduğu için silinemiyor.',
      });
    }
    return res.status(400).json({
      ok: false,
      message: `SQL Server ${fallbackPrefix} hatası: ${error.message}`,
    });
  }
  return next(error);
}

router.post('/databases', async (req, res) => {
  const conn = normalizeConnection(req.body?.connection);
  try {
    const result = await withMasterConnection(conn, async (masterPool) => {
      const [serverRes, dbRes] = await Promise.all([
        masterPool.request().query('SELECT @@SERVERNAME AS server_name'),
        masterPool.request().query(
          `SELECT name, database_id,
                  CASE WHEN name IN (N'master', N'tempdb', N'model', N'msdb') THEN 1 ELSE 0 END AS is_system
           FROM sys.databases
           WHERE state = 0
           ORDER BY is_system ASC, name ASC`
        ),
      ]);

      return {
        ok: true,
        serverName: serverRes.recordset[0]?.server_name || conn.server,
        databases: dbRes.recordset.map((row) => ({
          name: row.name,
          isSystem: Boolean(row.is_system),
        })),
      };
    });

    return res.json(result);
  } catch (error) {
    console.error('MSSQL veritabanları listelenemedi:', error.message);
    return res.status(400).json({
      ok: false,
      message: `SQL Server bağlantısı kurulamadı: ${error.message}`,
    });
  }
});

router.post('/databases/create', async (req, res, next) => {
  const conn = normalizeConnection(req.body?.connection);
  const dbName = String(req.body?.name || '').trim();

  if (!dbName || !SAFE_IDENTIFIER_RE.test(dbName)) {
    return res.status(400).json({
      ok: false,
      message:
        'Veritabanı adı harf veya "_" ile başlamalı; yalnızca harf, rakam, "_" veya "-" içermelidir.',
    });
  }
  if (SYSTEM_DATABASES.has(dbName.toLowerCase())) {
    return res.status(400).json({
      ok: false,
      message: 'Sistem veritabanı adları kullanılamaz.',
    });
  }

  try {
    await withMasterConnection(conn, async (masterPool) => {
      const existsRes = await masterPool
        .request()
        .input('dbName', sql.NVarChar(128), dbName)
        .query('SELECT 1 AS found FROM sys.databases WHERE name = @dbName');

      if (existsRes.recordset.length > 0) {
        throw createHttpError(409, `"${dbName}" veritabanı zaten mevcut.`);
      }

      await masterPool.request().query(`CREATE DATABASE ${escapeBracket(dbName)}`);
    });

    return res.status(201).json({ ok: true, database: dbName });
  } catch (error) {
    return handleRouteError(res, next, error, 'veritabanı oluşturma');
  }
});

router.post('/tables', async (req, res, next) => {
  const conn = normalizeConnection(req.body?.connection);
  try {
    const payload = await withVerifiedDatabase(conn, req.body?.database, async (dbPool, dbName) => {
      const result = await dbPool.request().query(
        `SELECT
           s.name AS schema_name,
           t.name AS table_name,
           ISNULL(SUM(p.rows), 0) AS row_count
         FROM sys.tables t
         INNER JOIN sys.schemas s ON s.schema_id = t.schema_id
         LEFT JOIN sys.partitions p ON p.object_id = t.object_id AND p.index_id IN (0, 1)
         WHERE t.is_ms_shipped = 0
         GROUP BY s.name, t.name
         ORDER BY s.name ASC, t.name ASC`
      );

      return {
        ok: true,
        database: dbName,
        tables: result.recordset.map((row) => ({
          schema: row.schema_name,
          name: row.table_name,
          fullName: `${row.schema_name}.${row.table_name}`,
          rowCount: Number(row.row_count) || 0,
        })),
      };
    });

    return res.json(payload);
  } catch (error) {
    return handleRouteError(res, next, error, 'tablo listeleme');
  }
});

router.post('/introspect', async (req, res, next) => {
  const conn = normalizeConnection(req.body?.connection);
  const selectedFilter = Array.isArray(req.body?.tables) ? new Set(req.body.tables) : null;

  try {
    const payload = await withVerifiedDatabase(conn, req.body?.database, async (dbPool, dbName) => {
      const [tablesRes, colsRes, idxRes, fkRes] = await Promise.all([
        dbPool.request().query(
          `SELECT t.object_id, s.name AS schema_name, t.name AS table_name
           FROM sys.tables t
           INNER JOIN sys.schemas s ON s.schema_id = t.schema_id
           WHERE t.is_ms_shipped = 0
           ORDER BY s.name, t.name`
        ),
        dbPool.request().query(
          `SELECT
             c.object_id,
             c.column_id,
             c.name AS column_name,
             tp.name AS data_type,
             c.max_length,
             c.precision,
             c.scale,
             c.is_nullable,
             c.is_identity,
             dc.definition AS default_definition
           FROM sys.columns c
           INNER JOIN sys.types tp ON tp.user_type_id = c.user_type_id
           LEFT JOIN sys.default_constraints dc ON dc.object_id = c.default_object_id
           ORDER BY c.object_id, c.column_id`
        ),
        dbPool.request().query(
          `SELECT
             ic.object_id,
             ic.column_id,
             i.is_primary_key,
             i.is_unique,
             i.is_unique_constraint,
             COUNT(*) OVER (PARTITION BY ic.object_id, ic.index_id) AS col_count
           FROM sys.index_columns ic
           INNER JOIN sys.indexes i ON i.object_id = ic.object_id AND i.index_id = ic.index_id
           WHERE ic.is_included_column = 0`
        ),
        dbPool.request().query(
          `SELECT
             fk.name AS fk_name,
             fkc.parent_object_id,
             fkc.parent_column_id,
             fkc.referenced_object_id,
             fkc.referenced_column_id,
             fk.delete_referential_action_desc,
             fk.update_referential_action_desc
           FROM sys.foreign_keys fk
           INNER JOIN sys.foreign_key_columns fkc ON fkc.constraint_object_id = fk.object_id`
        ),
      ]);

      const selectedRows = tablesRes.recordset.filter((row) => {
        if (!selectedFilter || selectedFilter.size === 0) return true;
        return selectedFilter.has(`${row.schema_name}.${row.table_name}`) || selectedFilter.has(row.table_name);
      });

      const selectedObjectIds = new Set(selectedRows.map((r) => r.object_id));

      const pkSet = new Set();
      const uniqueSet = new Set();
      const indexSet = new Set();

      for (const row of idxRes.recordset) {
        const key = `${row.object_id}:${row.column_id}`;
        if (row.is_primary_key) pkSet.add(key);
        else if ((row.is_unique || row.is_unique_constraint) && row.col_count === 1) uniqueSet.add(key);
        else indexSet.add(key);
      }

      const fkColumnSet = new Set();
      for (const fk of fkRes.recordset) {
        if (selectedObjectIds.has(fk.parent_object_id) && selectedObjectIds.has(fk.referenced_object_id)) {
          fkColumnSet.add(`${fk.parent_object_id}:${fk.parent_column_id}`);
        }
      }

      const colsByObjId = new Map();
      for (const c of colsRes.recordset) {
        if (!selectedObjectIds.has(c.object_id)) continue;
        if (!colsByObjId.has(c.object_id)) colsByObjId.set(c.object_id, []);
        colsByObjId.get(c.object_id).push(c);
      }

      const tableIdByObjId = new Map();
      const colIdByObjColKey = new Map();

      const tables = selectedRows.map((row, idx) => {
        const tableId = crypto.randomUUID();
        tableIdByObjId.set(row.object_id, tableId);
        const rawCols = colsByObjId.get(row.object_id) || [];

        const columns = rawCols.map((c) => {
          const colId = crypto.randomUUID();
          const key = `${row.object_id}:${c.column_id}`;
          colIdByObjColKey.set(key, colId);
          const mapped = mapSqlServerTypeToRelata(c);

          return {
            id: colId,
            name: c.column_name,
            type: mapped.type,
            typeParam: mapped.typeParam,
            isPk: pkSet.has(key),
            isFk: fkColumnSet.has(key),
            isUnique: uniqueSet.has(key),
            isNotNull: !c.is_nullable || pkSet.has(key),
            isIndexed: indexSet.has(key),
            isAutoIncrement: Boolean(c.is_identity),
            defaultValue: cleanDefaultDefinition(c.default_definition),
          };
        });

        const displayName =
          row.schema_name && row.schema_name !== 'dbo'
            ? `${row.schema_name}.${row.table_name}`
            : row.table_name;

        return {
          id: tableId,
          name: displayName,
          schemaName: row.schema_name,
          rawTableName: row.table_name,
          accent: 'navy',
          position: {
            x: 80 + (idx % 3) * 370,
            y: 80 + Math.floor(idx / 3) * 280,
          },
          columns,
        };
      });

      const relations = [];
      for (const fk of fkRes.recordset) {
        const sourceTableId = tableIdByObjId.get(fk.parent_object_id);
        const targetTableId = tableIdByObjId.get(fk.referenced_object_id);
        const sourceColumnId = colIdByObjColKey.get(`${fk.parent_object_id}:${fk.parent_column_id}`);
        const targetColumnId = colIdByObjColKey.get(
          `${fk.referenced_object_id}:${fk.referenced_column_id}`
        );
        if (!sourceTableId || !targetTableId || !sourceColumnId || !targetColumnId) continue;

        const isOneToOne = uniqueSet.has(`${fk.parent_object_id}:${fk.parent_column_id}`);
        relations.push({
          id: crypto.randomUUID(),
          sourceTableId,
          sourceColumnId,
          targetTableId,
          targetColumnId,
          cardinality: isOneToOne ? '1:1' : '1:N',
          onDelete: mapFkAction(fk.delete_referential_action_desc),
          onUpdate: mapFkAction(fk.update_referential_action_desc),
        });
      }

      return { ok: true, database: dbName, tables, relations };
    });

    return res.json(payload);
  } catch (error) {
    return handleRouteError(res, next, error, 'şema okuma');
  }
});

router.post('/apply-schema', async (req, res, next) => {
  const conn = normalizeConnection(req.body?.connection);
  const rawTables = Array.isArray(req.body?.tables) ? req.body.tables : [];
  const rawRelations = Array.isArray(req.body?.relations) ? req.body.relations : [];

  if (rawTables.length === 0) {
    return res.status(400).json({ ok: false, message: 'Tuvalde uygulanacak tablo bulunmuyor.' });
  }

  try {
    const summary = await withVerifiedDatabase(conn, req.body?.database, async (dbPool, dbName) => {
      if (SYSTEM_DATABASES.has(dbName.toLowerCase())) {
        throw createHttpError(400, 'Sistem veritabanlarına diyagram şeması uygulanamaz.');
      }

      // Tuval tablolarını doğrula
      const seenTables = new Set();
      const normalizedTables = rawTables.map((t) => {
        const { schemaName, tableName } = splitSchemaAndTable(t);
        if (!tableName || tableName.length > 128) {
          throw createHttpError(400, 'Tüm tabloların geçerli bir adı olmalıdır.');
        }
        if (
          dbName.toLowerCase() === 'relata' &&
          schemaName.toLowerCase() === 'dbo' &&
          ['users', 'projects', 'project_snapshots'].includes(tableName.toLowerCase())
        ) {
          throw createHttpError(
            400,
            `"relata" veritabanındaki sistem tablosu ("${tableName}") değiştirilemez.`
          );
        }

        const key = `${schemaName.toLowerCase()}.${tableName.toLowerCase()}`;
        if (seenTables.has(key)) {
          throw createHttpError(400, `"${schemaName}.${tableName}" tablosu tuvalde birden fazla kez geçiyor.`);
        }
        seenTables.add(key);

        const cols = Array.isArray(t.columns) ? t.columns : [];
        if (cols.length === 0) {
          throw createHttpError(400, `"${tableName}" tablosunda en az bir kolon bulunmalıdır.`);
        }
        const colNames = new Set();
        for (const c of cols) {
          const cKey = String(c.name || '').trim().toLowerCase();
          if (!cKey) throw createHttpError(400, `"${tableName}" tablosunda adsız kolon var.`);
          if (colNames.has(cKey)) {
            throw createHttpError(400, `"${tableName}" tablosunda "${c.name}" kolonu tekrar ediyor.`);
          }
          colNames.add(cKey);
        }

        return { ...t, schemaName, rawTableName: tableName };
      });

      const orderedTables = sortTablesByFkDependencies(normalizedTables, rawRelations);
      const tableMap = new Map(orderedTables.map((t) => [t.id, t]));

      // Mevcut veritabanı nesnelerini oku
      const [existingTablesRes, existingColsRes, existingFkRes, existingSchemasRes] =
        await Promise.all([
          dbPool.request().query(
            `SELECT t.object_id, s.name AS schema_name, t.name AS table_name
             FROM sys.tables t
             INNER JOIN sys.schemas s ON s.schema_id = t.schema_id
             WHERE t.is_ms_shipped = 0`
          ),
          dbPool.request().query(
            `SELECT c.object_id, LOWER(c.name) AS col_lower
             FROM sys.columns c`
          ),
          dbPool.request().query(
            `SELECT fkc.parent_object_id, LOWER(c.name) AS fk_col_lower
             FROM sys.foreign_key_columns fkc
             INNER JOIN sys.columns c
               ON c.object_id = fkc.parent_object_id AND c.column_id = fkc.parent_column_id`
          ),
          dbPool.request().query('SELECT name FROM sys.schemas'),
        ]);

      const schemaSet = new Set(existingSchemasRes.recordset.map((s) => s.name.toLowerCase()));
      const existingTableMap = new Map();
      for (const row of existingTablesRes.recordset) {
        existingTableMap.set(
          `${row.schema_name.toLowerCase()}.${row.table_name.toLowerCase()}`,
          row
        );
      }

      const colsByObjId = new Map();
      for (const c of existingColsRes.recordset) {
        if (!colsByObjId.has(c.object_id)) colsByObjId.set(c.object_id, new Set());
        colsByObjId.get(c.object_id).add(c.col_lower);
      }

      const fkColsByObjId = new Map();
      for (const fk of existingFkRes.recordset) {
        if (!fkColsByObjId.has(fk.parent_object_id)) fkColsByObjId.set(fk.parent_object_id, new Set());
        fkColsByObjId.get(fk.parent_object_id).add(fk.fk_col_lower);
      }

      const statements = [];
      const createdTables = [];
      const addedColumns = [];
      const addedConstraints = [];
      const skippedTables = [];

      const tx = new sql.Transaction(dbPool);
      await tx.begin();

      try {
        // 1. Tabloları ve eksik kolonları oluştur
        for (const table of orderedTables) {
          if (!schemaSet.has(table.schemaName.toLowerCase())) {
            throw createHttpError(400, `"${table.schemaName}" şeması hedef veritabanında bulunmuyor.`);
          }

          const key = `${table.schemaName.toLowerCase()}.${table.rawTableName.toLowerCase()}`;
          const qualified = `${escapeBracket(table.schemaName)}.${escapeBracket(table.rawTableName)}`;
          const existing = existingTableMap.get(key);

          if (!existing) {
            const pkCols = table.columns.filter((c) => c.isPk);
            const isSinglePk = pkCols.length === 1;
            const colDefs = table.columns.map((c) => buildTsqlColumnClause(c, isSinglePk, false));

            if (pkCols.length > 1) {
              const pkName = escapeBracket(`pk_${table.rawTableName}`);
              const pkColsSql = pkCols.map((c) => escapeBracket(c.name)).join(', ');
              colDefs.push(`CONSTRAINT ${pkName} PRIMARY KEY (${pkColsSql})`);
            }

            const createSql = `CREATE TABLE ${qualified} (\n  ${colDefs.join(',\n  ')}\n);`;
            await new sql.Request(tx).query(createSql);
            statements.push(createSql);
            createdTables.push(`${table.schemaName}.${table.rawTableName}`);

            for (const c of table.columns) {
              if (c.isIndexed && !c.isPk && !c.isUnique) {
                const idxName = escapeBracket(`idx_${table.rawTableName}_${c.name}`);
                const idxSql = `CREATE INDEX ${idxName} ON ${qualified} (${escapeBracket(c.name)});`;
                await new sql.Request(tx).query(idxSql);
                statements.push(idxSql);
              }
            }
          } else {
            const existingCols = colsByObjId.get(existing.object_id) || new Set();
            let tableUpdated = false;

            for (const c of table.columns) {
              const colLower = String(c.name).trim().toLowerCase();
              if (existingCols.has(colLower)) continue;

              const alterColSql = `ALTER TABLE ${qualified} ADD ${buildTsqlColumnClause(c, false, true)};`;
              await new sql.Request(tx).query(alterColSql);
              statements.push(alterColSql);
              addedColumns.push(`${table.rawTableName}.${c.name}`);
              existingCols.add(colLower);
              tableUpdated = true;
            }

            if (!tableUpdated) {
              skippedTables.push(`${table.schemaName}.${table.rawTableName}`);
            }
          }
        }

        // 2. Foreign Key ilişkilerini ekle (varsa atla)
        for (const rel of rawRelations) {
          if (rel.cardinality === 'N:M') continue;
          const srcTable = tableMap.get(rel.sourceTableId);
          const tgtTable = tableMap.get(rel.targetTableId);
          if (!srcTable || !tgtTable) continue;

          const srcCol = srcTable.columns.find((c) => c.id === rel.sourceColumnId);
          const tgtCol = tgtTable.columns.find((c) => c.id === rel.targetColumnId);
          if (!srcCol || !tgtCol) continue;

          const srcExisting = existingTableMap.get(
            `${srcTable.schemaName.toLowerCase()}.${srcTable.rawTableName.toLowerCase()}`
          );
          if (srcExisting) {
            const existingFkCols = fkColsByObjId.get(srcExisting.object_id);
            if (existingFkCols?.has(srcCol.name.toLowerCase())) continue;
          }

          const srcQualified = `${escapeBracket(srcTable.schemaName)}.${escapeBracket(srcTable.rawTableName)}`;
          const tgtQualified = `${escapeBracket(tgtTable.schemaName)}.${escapeBracket(tgtTable.rawTableName)}`;
          const fkName = `fk_${srcTable.rawTableName}_${srcCol.name}`;

          if (rel.cardinality === '1:1' && !srcCol.isPk && !srcCol.isUnique && !srcExisting) {
            const uqSql = `ALTER TABLE ${srcQualified} ADD CONSTRAINT ${escapeBracket(
              `uq_${srcTable.rawTableName}_${srcCol.name}`
            )} UNIQUE (${escapeBracket(srcCol.name)});`;
            await new sql.Request(tx).query(uqSql);
            statements.push(uqSql);
          }

          const onDelete = mapTsqlAction(rel.onDelete);
          const onUpdate = mapTsqlAction(rel.onUpdate);
          const clauses = [
            `ALTER TABLE ${srcQualified} ADD CONSTRAINT ${escapeBracket(fkName)}`,
            `FOREIGN KEY (${escapeBracket(srcCol.name)})`,
            `REFERENCES ${tgtQualified} (${escapeBracket(tgtCol.name)})`,
          ];
          if (onDelete !== 'NO ACTION') clauses.push(`ON DELETE ${onDelete}`);
          if (onUpdate !== 'NO ACTION') clauses.push(`ON UPDATE ${onUpdate}`);

          const fkSql = `${clauses.join(' ')};`;
          await new sql.Request(tx).query(fkSql);
          statements.push(fkSql);
          addedConstraints.push(fkName);
        }

        await tx.commit();
      } catch (txErr) {
        await tx.rollback().catch(() => {});
        throw txErr;
      }

      return {
        ok: true,
        database: dbName,
        createdTables,
        addedColumns,
        addedConstraints,
        skippedTables,
        executedSql: statements.join('\n\n'),
      };
    });

    return res.json(summary);
  } catch (error) {
    return handleRouteError(res, next, error, 'şema uygulama');
  }
});

router.post('/rows', async (req, res, next) => {
  const conn = normalizeConnection(req.body?.connection);
  const schemaName = String(req.body?.schema || 'dbo').trim() || 'dbo';
  const tableName = String(req.body?.table || '').trim();
  const limit = Math.min(200, Math.max(1, Number(req.body?.limit) || 100));

  try {
    const payload = await withVerifiedDatabase(conn, req.body?.database, async (dbPool, dbName) => {
      const tableInfo = await verifyTableExists(dbPool, schemaName, tableName);
      const colRecords = await fetchTableColumnsWithPk(dbPool, tableInfo.object_id);

      const rowsRes = await dbPool
        .request()
        .input('limit', sql.Int, limit)
        .query(
          `SELECT TOP (@limit) * FROM ${escapeBracket(tableInfo.schema_name)}.${escapeBracket(
            tableInfo.table_name
          )}`
        );

      return {
        ok: true,
        database: dbName,
        schema: tableInfo.schema_name,
        table: tableInfo.table_name,
        columns: colRecords.map((c) => ({
          name: c.column_name,
          dataType: c.data_type,
          isNullable: Boolean(c.is_nullable),
          isIdentity: Boolean(c.is_identity),
          isComputed: Boolean(c.is_computed),
          hasDefault: Boolean(c.has_default),
          isPrimaryKey: Boolean(c.is_pk),
        })),
        rows: rowsRes.recordset,
      };
    });

    return res.json(payload);
  } catch (error) {
    return handleRouteError(res, next, error, 'veri okuma');
  }
});

router.post('/rows/insert', async (req, res, next) => {
  const conn = normalizeConnection(req.body?.connection);
  const schemaName = String(req.body?.schema || 'dbo').trim() || 'dbo';
  const tableName = String(req.body?.table || '').trim();
  const values = req.body?.values || {};

  try {
    const insertedRow = await withVerifiedDatabase(conn, req.body?.database, async (dbPool) => {
      const tableInfo = await verifyTableExists(dbPool, schemaName, tableName);
      const colRecords = await fetchTableColumnsWithPk(dbPool, tableInfo.object_id);

      const colMap = new Map(colRecords.map((c) => [c.column_name, c]));
      const insertCols = [];
      const paramNames = [];
      const request = dbPool.request();

      let idx = 0;
      for (const [colName, rawVal] of Object.entries(values)) {
        const colMeta = colMap.get(colName);
        if (!colMeta || colMeta.is_identity || colMeta.is_computed) continue;
        if (rawVal === '' || rawVal === null || rawVal === undefined) continue;

        let parsedVal;
        try {
          parsedVal = parseValueForSqlType(rawVal, colMeta.data_type);
        } catch (parseErr) {
          throw createHttpError(400, `${colName}: ${parseErr.message}`);
        }

        const paramName = `p${idx++}`;
        insertCols.push(escapeBracket(colMeta.column_name));
        paramNames.push(`@${paramName}`);
        request.input(paramName, parsedVal);
      }

      const qualifiedTable = `${escapeBracket(tableInfo.schema_name)}.${escapeBracket(
        tableInfo.table_name
      )}`;

      const sqlText =
        insertCols.length > 0
          ? `INSERT INTO ${qualifiedTable} (${insertCols.join(', ')}) OUTPUT INSERTED.* VALUES (${paramNames.join(', ')})`
          : `INSERT INTO ${qualifiedTable} OUTPUT INSERTED.* DEFAULT VALUES`;

      const insertedRes = await request.query(sqlText);
      return insertedRes.recordset[0] || null;
    });

    return res.status(201).json({ ok: true, insertedRow });
  } catch (error) {
    return handleRouteError(res, next, error, 'veri ekleme');
  }
});

router.post('/rows/update', async (req, res, next) => {
  const conn = normalizeConnection(req.body?.connection);
  const schemaName = String(req.body?.schema || 'dbo').trim() || 'dbo';
  const tableName = String(req.body?.table || '').trim();
  const primaryKeys = req.body?.primaryKeys || {};
  const values = req.body?.values || {};

  try {
    const updatedRow = await withVerifiedDatabase(conn, req.body?.database, async (dbPool) => {
      const tableInfo = await verifyTableExists(dbPool, schemaName, tableName);
      const colRecords = await fetchTableColumnsWithPk(dbPool, tableInfo.object_id);
      const pkCols = colRecords.filter((c) => Boolean(c.is_pk));
      const colMap = new Map(colRecords.map((c) => [c.column_name, c]));

      const request = dbPool.request();
      const whereClause = bindPrimaryKeyWhereClause(request, pkCols, primaryKeys);

      const setClauses = [];
      let idx = 0;

      for (const [colName, rawVal] of Object.entries(values)) {
        const colMeta = colMap.get(colName);
        if (!colMeta || colMeta.is_identity || colMeta.is_computed) continue;

        if (rawVal === '' || rawVal === null || rawVal === undefined) {
          if (!colMeta.is_nullable) {
            throw createHttpError(400, `"${colName}" kolonu NULL olamaz.`);
          }
          setClauses.push(`${escapeBracket(colMeta.column_name)} = NULL`);
          continue;
        }

        let parsedVal;
        try {
          parsedVal = parseValueForSqlType(rawVal, colMeta.data_type);
        } catch (parseErr) {
          throw createHttpError(400, `${colName}: ${parseErr.message}`);
        }

        const paramName = `u${idx++}`;
        request.input(paramName, parsedVal);
        setClauses.push(`${escapeBracket(colMeta.column_name)} = @${paramName}`);
      }

      if (setClauses.length === 0) {
        throw createHttpError(400, 'Güncellenecek düzenlenebilir kolon bulunamadı.');
      }

      const qualifiedTable = `${escapeBracket(tableInfo.schema_name)}.${escapeBracket(
        tableInfo.table_name
      )}`;
      const sqlText = `UPDATE ${qualifiedTable} SET ${setClauses.join(', ')} OUTPUT INSERTED.* WHERE ${whereClause}`;
      const updateRes = await request.query(sqlText);

      if (updateRes.recordset.length === 0) {
        throw createHttpError(404, 'Güncellenecek kayıt bulunamadı.');
      }

      return updateRes.recordset[0];
    });

    return res.json({ ok: true, updatedRow });
  } catch (error) {
    return handleRouteError(res, next, error, 'veri güncelleme');
  }
});

router.post('/rows/delete', async (req, res, next) => {
  const conn = normalizeConnection(req.body?.connection);
  const schemaName = String(req.body?.schema || 'dbo').trim() || 'dbo';
  const tableName = String(req.body?.table || '').trim();
  const primaryKeys = req.body?.primaryKeys || {};

  try {
    const deletedRow = await withVerifiedDatabase(conn, req.body?.database, async (dbPool) => {
      const tableInfo = await verifyTableExists(dbPool, schemaName, tableName);
      const colRecords = await fetchTableColumnsWithPk(dbPool, tableInfo.object_id);
      const pkCols = colRecords.filter((c) => Boolean(c.is_pk));

      const request = dbPool.request();
      const whereClause = bindPrimaryKeyWhereClause(request, pkCols, primaryKeys);

      const qualifiedTable = `${escapeBracket(tableInfo.schema_name)}.${escapeBracket(
        tableInfo.table_name
      )}`;
      const sqlText = `DELETE FROM ${qualifiedTable} OUTPUT DELETED.* WHERE ${whereClause}`;
      const delRes = await request.query(sqlText);

      if (delRes.recordset.length === 0) {
        throw createHttpError(404, 'Silinecek kayıt bulunamadı.');
      }

      return delRes.recordset[0];
    });

    return res.json({ ok: true, deletedRow });
  } catch (error) {
    return handleRouteError(res, next, error, 'veri silme');
  }
});

export default router;
