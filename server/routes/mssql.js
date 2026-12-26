import crypto from 'node:crypto';
import { Router } from 'express';
import { openCustomConnection, sql } from '../db/pool.js';
import { requireAuth } from '../middleware/authMiddleware.js';
import {
  assertSafeUserQuery,
  buildTsqlColumnClause,
  cleanDefaultDefinition,
  createHttpError,
  escapeBracket,
  escapeSqlLikePattern,
  isSearchableColumnType,
  mapFkAction,
  mapSqlServerTypeToRelata,
  mapTsqlAction,
  normalizeConnection,
  parseValueForSqlType,
  SAFE_IDENTIFIER_RE,
  serializeQueryRecordset,
  sortTablesByFkDependencies,
  splitSchemaAndTable,
  splitSqlBatches,
  SYSTEM_DATABASES,
} from '../utils/mssqlHelpers.js';
import { computeSchemaDiff } from '../utils/schemaDiff.js';

const router = Router();
router.use(requireAuth);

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

async function introspectRawDatabaseMetadata(dbPool) {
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

  return {
    tables: tablesRes.recordset,
    columns: colsRes.recordset,
    indexes: idxRes.recordset,
    fks: fkRes.recordset,
  };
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

function handleRouteError(res, next, error, fallbackPrefix) {
  if (error.statusCode) {
    return res.status(error.statusCode).json({ ok: false, message: error.message });
  }
  if (error.number) {
    if (error.number === 547 && fallbackPrefix === 'veri silme') {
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
      const [tableResult, viewResult, procResult] = await Promise.all([
        dbPool.request().query(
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
        ),
        dbPool.request().query(
          `SELECT s.name AS schema_name, v.name AS view_name, v.modify_date
           FROM sys.views v
           INNER JOIN sys.schemas s ON s.schema_id = v.schema_id
           WHERE v.is_ms_shipped = 0
           ORDER BY s.name ASC, v.name ASC`
        ),
        dbPool.request().query(
          `SELECT
             s.name AS schema_name,
             p.name AS proc_name,
             p.modify_date,
             COUNT(pr.parameter_id) AS param_count
           FROM sys.procedures p
           INNER JOIN sys.schemas s ON s.schema_id = p.schema_id
           LEFT JOIN sys.parameters pr ON pr.object_id = p.object_id AND pr.parameter_id > 0
           WHERE p.is_ms_shipped = 0
           GROUP BY s.name, p.name, p.modify_date
           ORDER BY s.name ASC, p.name ASC`
        ),
      ]);

      return {
        ok: true,
        database: dbName,
        tables: tableResult.recordset.map((row) => ({
          schema: row.schema_name,
          name: row.table_name,
          fullName: `${row.schema_name}.${row.table_name}`,
          rowCount: Number(row.row_count) || 0,
        })),
        views: viewResult.recordset.map((row) => ({
          schema: row.schema_name,
          name: row.view_name,
          fullName: `${row.schema_name}.${row.view_name}`,
          modifyDate: row.modify_date,
        })),
        procedures: procResult.recordset.map((row) => ({
          schema: row.schema_name,
          name: row.proc_name,
          fullName: `${row.schema_name}.${row.proc_name}`,
          paramCount: Number(row.param_count) || 0,
          modifyDate: row.modify_date,
        })),
      };
    });

    return res.json(payload);
  } catch (error) {
    return handleRouteError(res, next, error, 'nesne listeleme');
  }
});

router.post('/introspect', async (req, res, next) => {
  const conn = normalizeConnection(req.body?.connection);
  const selectedFilter = Array.isArray(req.body?.tables) ? new Set(req.body.tables) : null;

  try {
    const payload = await withVerifiedDatabase(conn, req.body?.database, async (dbPool, dbName) => {
      const rawMeta = await introspectRawDatabaseMetadata(dbPool);
      const tableRecords = rawMeta.tables;
      const colRecords = rawMeta.columns;
      const idxRecords = rawMeta.indexes;
      const fkRecords = rawMeta.fks;

      const selectedRows = tableRecords.filter((row) => {
        if (!selectedFilter || selectedFilter.size === 0) return true;
        return (
          selectedFilter.has(`${row.schema_name}.${row.table_name}`) ||
          selectedFilter.has(row.table_name)
        );
      });

      const selectedObjectIds = new Set(selectedRows.map((r) => r.object_id));

      const pkSet = new Set();
      const uniqueSet = new Set();
      const indexSet = new Set();

      for (const row of idxRecords) {
        const key = `${row.object_id}:${row.column_id}`;
        if (row.is_primary_key) pkSet.add(key);
        else if ((row.is_unique || row.is_unique_constraint) && row.col_count === 1) uniqueSet.add(key);
        else indexSet.add(key);
      }

      const fkColumnSet = new Set();
      for (const fk of fkRecords) {
        if (selectedObjectIds.has(fk.parent_object_id) && selectedObjectIds.has(fk.referenced_object_id)) {
          fkColumnSet.add(`${fk.parent_object_id}:${fk.parent_column_id}`);
        }
      }

      const colsByObjId = new Map();
      for (const c of colRecords) {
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
      for (const fk of fkRecords) {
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
  const search = String(req.body?.search || '').trim();
  const requestedOrderBy = String(req.body?.orderBy || '').trim();
  const orderDir = String(req.body?.orderDir || '').toUpperCase() === 'DESC' ? 'DESC' : 'ASC';
  const pageSize = Math.min(200, Math.max(1, Number(req.body?.pageSize ?? req.body?.limit) || 50));
  const page = Math.max(1, Number(req.body?.page) || 1);

  try {
    const payload = await withVerifiedDatabase(conn, req.body?.database, async (dbPool, dbName) => {
      const tableInfo = await verifyTableExists(dbPool, schemaName, tableName);
      const colRecords = await fetchTableColumnsWithPk(dbPool, tableInfo.object_id);
      const qualifiedTable = `${escapeBracket(tableInfo.schema_name)}.${escapeBracket(
        tableInfo.table_name
      )}`;

      const countRequest = dbPool.request();
      const rowsRequest = dbPool.request();

      let whereClause = '';
      if (search) {
        const searchableCols = colRecords.filter((c) => isSearchableColumnType(c.data_type));
        if (searchableCols.length > 0) {
          const pattern = `%${escapeSqlLikePattern(search)}%`;
          countRequest.input('searchPattern', sql.NVarChar(sql.MAX), pattern);
          rowsRequest.input('searchPattern', sql.NVarChar(sql.MAX), pattern);
          const predicates = searchableCols.map(
            (c) => `CAST(${escapeBracket(c.column_name)} AS NVARCHAR(MAX)) LIKE @searchPattern ESCAPE N'\\'`
          );
          whereClause = `WHERE (${predicates.join(' OR ')})`;
        }
      }

      const sortCol =
        colRecords.find((c) => c.column_name === requestedOrderBy) ||
        colRecords.find((c) => Boolean(c.is_pk)) ||
        colRecords[0];
      const orderByClause = sortCol
        ? `ORDER BY ${escapeBracket(sortCol.column_name)} ${orderDir}`
        : '';

      const countRes = await countRequest.query(
        `SELECT COUNT_BIG(*) AS total_count FROM ${qualifiedTable} ${whereClause}`
      );
      const totalCount = Number(countRes.recordset[0]?.total_count) || 0;
      const totalPages = Math.max(1, Math.ceil(totalCount / pageSize));
      const safePage = Math.min(page, totalPages);
      const offset = (safePage - 1) * pageSize;

      let rows = [];
      if (orderByClause) {
        rowsRequest.input('offset', sql.Int, offset);
        rowsRequest.input('pageSize', sql.Int, pageSize);
        const rowsRes = await rowsRequest.query(
          `SELECT * FROM ${qualifiedTable} ${whereClause} ${orderByClause} OFFSET @offset ROWS FETCH NEXT @pageSize ROWS ONLY`
        );
        rows = rowsRes.recordset;
      }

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
        rows,
        totalCount,
        page: safePage,
        pageSize,
        totalPages,
        orderBy: sortCol?.column_name || '',
        orderDir,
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

router.post('/query', async (req, res, next) => {
  const conn = normalizeConnection(req.body?.connection);
  const rawSql = String(req.body?.sqlText || '');
  const maxRows = Math.min(500, Math.max(10, Number(req.body?.maxRows) || 200));

  if (!rawSql.trim()) {
    return res.status(400).json({ ok: false, message: 'Çalıştırılacak SQL sorgusu boş olamaz.' });
  }
  if (rawSql.length > 50000) {
    return res.status(400).json({ ok: false, message: 'Sorgu metni 50.000 karakteri aşamaz.' });
  }

  const batches = splitSqlBatches(rawSql);
  if (batches.length === 0) {
    return res.status(400).json({ ok: false, message: 'Geçerli bir SQL ifadesi bulunamadı.' });
  }
  if (batches.length > 20) {
    return res.status(400).json({ ok: false, message: 'Tek seferde en fazla 20 GO bloğu çalıştırılabilir.' });
  }

  try {
    const startedAt = Date.now();
    const result = await withVerifiedDatabase(conn, req.body?.database, async (dbPool, dbName) => {
      assertSafeUserQuery(dbName, batches);

      const executedBatches = [];
      for (let i = 0; i < batches.length; i += 1) {
        const batchSql = batches[i];
        const queryRes = await dbPool.request().query(batchSql);
        const rowsAffected = Array.isArray(queryRes.rowsAffected)
          ? queryRes.rowsAffected.reduce((sum, count) => sum + (Number(count) || 0), 0)
          : 0;

        const sets =
          Array.isArray(queryRes.recordsets) && queryRes.recordsets.length > 0
            ? queryRes.recordsets.map((rs) => serializeQueryRecordset(rs, maxRows))
            : [];

        executedBatches.push({
          batchIndex: i + 1,
          rowsAffected,
          resultSets: sets,
        });
      }

      return {
        ok: true,
        database: dbName,
        durationMs: Date.now() - startedAt,
        batches: executedBatches,
      };
    });

    return res.json(result);
  } catch (error) {
    return handleRouteError(res, next, error, 'sorgu çalıştırma');
  }
});

router.post('/object-definition', async (req, res, next) => {
  const conn = normalizeConnection(req.body?.connection);
  const schemaName = String(req.body?.schema || 'dbo').trim() || 'dbo';
  const objName = String(req.body?.name || '').trim();
  const kind = req.body?.kind === 'procedure' ? 'procedure' : 'view';

  if (!objName) {
    return res.status(400).json({ ok: false, message: 'Nesne adı zorunludur.' });
  }

  try {
    const payload = await withVerifiedDatabase(conn, req.body?.database, async (dbPool, dbName) => {
      const lookupQuery =
        kind === 'procedure'
          ? `SELECT p.object_id, s.name AS schema_name, p.name AS obj_name, OBJECT_DEFINITION(p.object_id) AS definition
             FROM sys.procedures p
             INNER JOIN sys.schemas s ON s.schema_id = p.schema_id
             WHERE p.is_ms_shipped = 0 AND s.name = @schemaName AND p.name = @objName`
          : `SELECT v.object_id, s.name AS schema_name, v.name AS obj_name, OBJECT_DEFINITION(v.object_id) AS definition
             FROM sys.views v
             INNER JOIN sys.schemas s ON s.schema_id = v.schema_id
             WHERE v.is_ms_shipped = 0 AND s.name = @schemaName AND v.name = @objName`;

      const objRes = await dbPool
        .request()
        .input('schemaName', sql.NVarChar(128), schemaName)
        .input('objName', sql.NVarChar(128), objName)
        .query(lookupQuery);

      if (objRes.recordset.length === 0) {
        throw createHttpError(404, `"${schemaName}.${objName}" nesnesi bulunamadı.`);
      }

      const obj = objRes.recordset[0];
      const qualified = `${escapeBracket(obj.schema_name)}.${escapeBracket(obj.obj_name)}`;

      if (kind === 'procedure') {
        const paramRes = await dbPool
          .request()
          .input('objectId', sql.Int, obj.object_id)
          .query(
            `SELECT
               pr.name AS param_name,
               tp.name AS data_type,
               pr.max_length,
               pr.is_output,
               pr.has_default_value
             FROM sys.parameters pr
             INNER JOIN sys.types tp ON tp.user_type_id = pr.user_type_id
             WHERE pr.object_id = @objectId AND pr.parameter_id > 0
             ORDER BY pr.parameter_id ASC`
          );

        const parameters = paramRes.recordset.map((p) => ({
          name: p.param_name,
          dataType: p.data_type,
          isOutput: Boolean(p.is_output),
          hasDefault: Boolean(p.has_default_value),
        }));

        const sampleArgs = parameters
          .map((p) => `  ${p.name} = NULL${p.isOutput ? ' OUTPUT' : ''} -- ${p.dataType}`)
          .join(',\n');
        const sampleQuery =
          parameters.length > 0 ? `EXEC ${qualified}\n${sampleArgs};` : `EXEC ${qualified};`;

        return {
          ok: true,
          database: dbName,
          kind,
          schema: obj.schema_name,
          name: obj.obj_name,
          fullName: `${obj.schema_name}.${obj.obj_name}`,
          definition: obj.definition || '-- Tanım okunamadı (şifreli veya yetki kısıtlı olabilir).',
          columns: [],
          parameters,
          sampleQuery,
        };
      }

      const colRecords = await fetchTableColumnsWithPk(dbPool, obj.object_id);
      return {
        ok: true,
        database: dbName,
        kind,
        schema: obj.schema_name,
        name: obj.obj_name,
        fullName: `${obj.schema_name}.${obj.obj_name}`,
        definition: obj.definition || '-- Tanım okunamadı.',
        columns: colRecords.map((c) => ({
          name: c.column_name,
          dataType: c.data_type,
          isNullable: Boolean(c.is_nullable),
        })),
        parameters: [],
        sampleQuery: `SELECT TOP 100 * FROM ${qualified};`,
      };
    });

    return res.json(payload);
  } catch (error) {
    return handleRouteError(res, next, error, 'nesne tanımı okuma');
  }
});

router.post('/diff', async (req, res, next) => {
  const conn = normalizeConnection(req.body?.connection);
  const canvasTables = Array.isArray(req.body?.tables) ? req.body.tables : [];
  const canvasRelations = Array.isArray(req.body?.relations) ? req.body.relations : [];

  try {
    const diff = await withVerifiedDatabase(conn, req.body?.database, async (dbPool, dbName) => {
      const rawMeta = await introspectRawDatabaseMetadata(dbPool);
      const result = computeSchemaDiff({
        canvasTables,
        canvasRelations,
        dbTables: rawMeta.tables,
        dbColumns: rawMeta.columns,
        dbIndexes: rawMeta.indexes,
        dbFks: rawMeta.fks,
      });

      return {
        ok: true,
        database: dbName,
        ...result,
      };
    });

    return res.json(diff);
  } catch (error) {
    return handleRouteError(res, next, error, 'şema karşılaştırma');
  }
});

export default router;
