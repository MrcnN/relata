import crypto from 'node:crypto';
import { Router } from 'express';
import { openCustomConnection, sql } from '../db/pool.js';
import { requireAuth } from '../middleware/authMiddleware.js';

const router = Router();
router.use(requireAuth);

function escapeBracket(identifier) {
  return `[${String(identifier).replace(/\]/g, ']]')}]`;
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
    const err = new Error('Veritabanı adı zorunludur.');
    err.statusCode = 400;
    throw err;
  }

  const res = await connPool
    .request()
    .input('dbName', sql.NVarChar(128), dbName)
    .query('SELECT name FROM sys.databases WHERE state = 0 AND name = @dbName');

  if (res.recordset.length === 0) {
    const err = new Error(`"${dbName}" veritabanı bulunamadı veya erişilebilir değil.`);
    err.statusCode = 404;
    throw err;
  }

  return res.recordset[0].name;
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
    const err = new Error(`"${schemaName}.${tableName}" tablosu bulunamadı.`);
    err.statusCode = 404;
    throw err;
  }

  return res.recordset[0];
}

function mapSqlServerTypeToRelata(row) {
  const raw = String(row.data_type || '').toLowerCase();
  const maxLen = Number(row.max_length);
  const precision = Number(row.precision);
  const scale = Number(row.scale);

  if (raw === 'uniqueidentifier') {
    return { type: 'UUID', typeParam: '' };
  }
  if (raw === 'bigint') {
    return { type: 'BIGINT', typeParam: '' };
  }
  if (raw === 'int' || raw === 'smallint' || raw === 'tinyint') {
    return { type: 'INT', typeParam: '' };
  }
  if (raw === 'bit') {
    return { type: 'BOOLEAN', typeParam: '' };
  }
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
  if (raw === 'text' || raw === 'ntext') {
    return { type: 'TEXT', typeParam: '' };
  }
  if (raw === 'nvarchar' || raw === 'nchar') {
    if (maxLen === -1) return { type: 'TEXT', typeParam: '' };
    const charLen = Math.max(1, Math.floor(maxLen / 2));
    return { type: 'VARCHAR', typeParam: String(charLen) };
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
  return String(rawVal);
}

router.post('/databases', async (req, res, next) => {
  const conn = normalizeConnection(req.body?.connection);
  let masterPool = null;
  try {
    masterPool = await openCustomConnection({ ...conn, database: 'master' });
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

    return res.json({
      ok: true,
      serverName: serverRes.recordset[0]?.server_name || conn.server,
      databases: dbRes.recordset.map((row) => ({
        name: row.name,
        isSystem: Boolean(row.is_system),
      })),
    });
  } catch (error) {
    console.error('MSSQL veritabanları listelenemedi:', error.message);
    return res.status(400).json({
      ok: false,
      message: `SQL Server bağlantısı kurulamadı: ${error.message}`,
    });
  } finally {
    if (masterPool) await masterPool.close().catch(() => {});
  }
});

router.post('/tables', async (req, res, next) => {
  const conn = normalizeConnection(req.body?.connection);
  let masterPool = null;
  let dbPool = null;
  try {
    masterPool = await openCustomConnection({ ...conn, database: 'master' });
    const dbName = await resolveVerifiedDatabase(masterPool, req.body?.database);
    await masterPool.close();
    masterPool = null;

    dbPool = await openCustomConnection({ ...conn, database: dbName });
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

    return res.json({
      ok: true,
      database: dbName,
      tables: result.recordset.map((row) => ({
        schema: row.schema_name,
        name: row.table_name,
        fullName: `${row.schema_name}.${row.table_name}`,
        rowCount: Number(row.row_count) || 0,
      })),
    });
  } catch (error) {
    if (error.statusCode) {
      return res.status(error.statusCode).json({ ok: false, message: error.message });
    }
    return next(error);
  } finally {
    if (masterPool) await masterPool.close().catch(() => {});
    if (dbPool) await dbPool.close().catch(() => {});
  }
});

router.post('/introspect', async (req, res, next) => {
  const conn = normalizeConnection(req.body?.connection);
  const selectedFilter = Array.isArray(req.body?.tables) ? new Set(req.body.tables) : null;
  let masterPool = null;
  let dbPool = null;

  try {
    masterPool = await openCustomConnection({ ...conn, database: 'master' });
    const dbName = await resolveVerifiedDatabase(masterPool, req.body?.database);
    await masterPool.close();
    masterPool = null;

    dbPool = await openCustomConnection({ ...conn, database: dbName });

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

    return res.json({
      ok: true,
      database: dbName,
      tables,
      relations,
    });
  } catch (error) {
    if (error.statusCode) {
      return res.status(error.statusCode).json({ ok: false, message: error.message });
    }
    return next(error);
  } finally {
    if (masterPool) await masterPool.close().catch(() => {});
    if (dbPool) await dbPool.close().catch(() => {});
  }
});

router.post('/rows', async (req, res, next) => {
  const conn = normalizeConnection(req.body?.connection);
  const schemaName = String(req.body?.schema || 'dbo').trim() || 'dbo';
  const tableName = String(req.body?.table || '').trim();
  const limit = Math.min(200, Math.max(1, Number(req.body?.limit) || 100));

  let masterPool = null;
  let dbPool = null;

  try {
    masterPool = await openCustomConnection({ ...conn, database: 'master' });
    const dbName = await resolveVerifiedDatabase(masterPool, req.body?.database);
    await masterPool.close();
    masterPool = null;

    dbPool = await openCustomConnection({ ...conn, database: dbName });
    const tableInfo = await verifyTableExists(dbPool, schemaName, tableName);

    const colsRes = await dbPool
      .request()
      .input('objectId', sql.Int, tableInfo.object_id)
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

    const rowsRes = await dbPool
      .request()
      .input('limit', sql.Int, limit)
      .query(
        `SELECT TOP (@limit) * FROM ${escapeBracket(tableInfo.schema_name)}.${escapeBracket(
          tableInfo.table_name
        )}`
      );

    return res.json({
      ok: true,
      database: dbName,
      schema: tableInfo.schema_name,
      table: tableInfo.table_name,
      columns: colsRes.recordset.map((c) => ({
        name: c.column_name,
        dataType: c.data_type,
        isNullable: Boolean(c.is_nullable),
        isIdentity: Boolean(c.is_identity),
        isComputed: Boolean(c.is_computed),
        hasDefault: Boolean(c.has_default),
        isPrimaryKey: Boolean(c.is_pk),
      })),
      rows: rowsRes.recordset,
    });
  } catch (error) {
    if (error.statusCode) {
      return res.status(error.statusCode).json({ ok: false, message: error.message });
    }
    return next(error);
  } finally {
    if (masterPool) await masterPool.close().catch(() => {});
    if (dbPool) await dbPool.close().catch(() => {});
  }
});

router.post('/rows/insert', async (req, res, next) => {
  const conn = normalizeConnection(req.body?.connection);
  const schemaName = String(req.body?.schema || 'dbo').trim() || 'dbo';
  const tableName = String(req.body?.table || '').trim();
  const values = req.body?.values || {};

  let masterPool = null;
  let dbPool = null;

  try {
    masterPool = await openCustomConnection({ ...conn, database: 'master' });
    const dbName = await resolveVerifiedDatabase(masterPool, req.body?.database);
    await masterPool.close();
    masterPool = null;

    dbPool = await openCustomConnection({ ...conn, database: dbName });
    const tableInfo = await verifyTableExists(dbPool, schemaName, tableName);

    const colsRes = await dbPool
      .request()
      .input('objectId', sql.Int, tableInfo.object_id)
      .query(
        `SELECT c.name AS column_name, tp.name AS data_type, c.is_identity, c.is_computed
         FROM sys.columns c
         INNER JOIN sys.types tp ON tp.user_type_id = c.user_type_id
         WHERE c.object_id = @objectId`
      );

    const colMap = new Map(colsRes.recordset.map((c) => [c.column_name, c]));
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
        return res.status(400).json({ ok: false, message: `${colName}: ${parseErr.message}` });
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
    return res.status(201).json({
      ok: true,
      insertedRow: insertedRes.recordset[0] || null,
    });
  } catch (error) {
    if (error.statusCode) {
      return res.status(error.statusCode).json({ ok: false, message: error.message });
    }
    if (error.number) {
      return res.status(400).json({
        ok: false,
        message: `SQL Server veri ekleme hatası: ${error.message}`,
      });
    }
    return next(error);
  } finally {
    if (masterPool) await masterPool.close().catch(() => {});
    if (dbPool) await dbPool.close().catch(() => {});
  }
});

export default router;
