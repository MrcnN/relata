import {
  cleanDefaultDefinition,
  mapRelataColumnTypeToTsql,
  mapSqlServerTypeToRelata,
  splitSchemaAndTable,
} from './mssqlHelpers.js';

function getNormalizedDbColumnSignature(dbCol) {
  const mapped = mapSqlServerTypeToRelata(dbCol);
  return {
    typeSql: mapRelataColumnTypeToTsql(mapped).toUpperCase(),
    isNotNull: !dbCol.is_nullable,
    isAutoIncrement: Boolean(dbCol.is_identity),
    defaultValue: cleanDefaultDefinition(dbCol.default_definition),
  };
}

function getNormalizedCanvasColumnSignature(col) {
  return {
    typeSql: mapRelataColumnTypeToTsql(col).toUpperCase(),
    isNotNull: Boolean(col.isNotNull || col.isPk),
    isAutoIncrement: Boolean(col.isAutoIncrement),
    defaultValue: String(col.defaultValue || '').trim(),
  };
}

/**
 * Tuvaldeki Relata şeması ile SQL Server üzerindeki mevcut veritabanı nesnelerini karşılaştırır.
 */
export function computeSchemaDiff({
  canvasTables = [],
  canvasRelations = [],
  dbTables = [],
  dbColumns = [],
  dbIndexes = [],
  dbFks = [],
}) {
  const dbTableByKey = new Map();
  const dbTableById = new Map();

  for (const row of dbTables) {
    const key = `${row.schema_name.toLowerCase()}.${row.table_name.toLowerCase()}`;
    dbTableByKey.set(key, row);
    dbTableById.set(row.object_id, row);
  }

  const dbColsByObjId = new Map();
  for (const c of dbColumns) {
    if (!dbColsByObjId.has(c.object_id)) dbColsByObjId.set(c.object_id, []);
    dbColsByObjId.get(c.object_id).push(c);
  }

  const dbPkSet = new Set();
  for (const idx of dbIndexes) {
    if (idx.is_primary_key) {
      dbPkSet.add(`${idx.object_id}:${idx.column_id}`);
    }
  }

  const dbFkColsByObjId = new Map();
  for (const fk of dbFks) {
    if (!dbFkColsByObjId.has(fk.parent_object_id)) {
      dbFkColsByObjId.set(fk.parent_object_id, new Set());
    }
    const parentCols = dbColsByObjId.get(fk.parent_object_id) || [];
    const colMeta = parentCols.find((c) => c.column_id === fk.parent_column_id);
    if (colMeta) {
      dbFkColsByObjId.get(fk.parent_object_id).add(colMeta.column_name.toLowerCase());
    }
  }

  const canvasTableByKey = new Map();
  const canvasTableById = new Map();
  const results = [];

  let newTablesCount = 0;
  let updatedTablesCount = 0;
  let newColumnsCount = 0;
  let missingFksCount = 0;
  let mismatchesCount = 0;
  let onlyInDbTablesCount = 0;
  let onlyInDbColumnsCount = 0;

  for (const table of canvasTables) {
    const { schemaName, tableName } = splitSchemaAndTable(table);
    const fullName = `${schemaName}.${tableName}`;
    const key = fullName.toLowerCase();
    const normalizedTable = { ...table, schemaName, rawTableName: tableName };

    canvasTableByKey.set(key, normalizedTable);
    canvasTableById.set(table.id, normalizedTable);

    const dbTable = dbTableByKey.get(key);
    const canvasCols = Array.isArray(table.columns) ? table.columns : [];

    if (!dbTable) {
      newTablesCount += 1;
      results.push({
        key,
        schemaName,
        tableName,
        fullName,
        status: 'create_in_db',
        canvasColumnCount: canvasCols.length,
        dbColumnCount: 0,
        addedColumnsInCanvas: canvasCols.map((c) => ({
          name: c.name,
          typeSql: mapRelataColumnTypeToTsql(c),
        })),
        onlyInDbColumns: [],
        columnMismatches: [],
        missingFksInDb: [],
      });
      continue;
    }

    const dbObjCols = dbColsByObjId.get(dbTable.object_id) || [];
    const dbColMap = new Map(dbObjCols.map((c) => [c.column_name.toLowerCase(), c]));
    const canvasColNames = new Set(canvasCols.map((c) => String(c.name || '').trim().toLowerCase()));

    const addedColumnsInCanvas = [];
    const columnMismatches = [];

    for (const cCol of canvasCols) {
      const colName = String(cCol.name || '').trim();
      const colLower = colName.toLowerCase();
      const dCol = dbColMap.get(colLower);

      if (!dCol) {
        addedColumnsInCanvas.push({
          name: colName,
          typeSql: mapRelataColumnTypeToTsql(cCol),
        });
        newColumnsCount += 1;
        continue;
      }

      const cSig = getNormalizedCanvasColumnSignature(cCol);
      const dSig = getNormalizedDbColumnSignature(dCol);
      const isDbPk = dbPkSet.has(`${dbTable.object_id}:${dCol.column_id}`);

      const differences = [];
      if (cSig.typeSql !== dSig.typeSql) {
        differences.push(`Tip: Tuval ${cSig.typeSql} ↔ SQL ${dSig.typeSql}`);
      }
      if (!isDbPk && !cCol.isPk && cSig.isNotNull !== dSig.isNotNull) {
        differences.push(
          `Null: Tuval ${cSig.isNotNull ? 'NOT NULL' : 'NULL'} ↔ SQL ${dSig.isNotNull ? 'NOT NULL' : 'NULL'}`
        );
      }

      if (differences.length > 0) {
        columnMismatches.push({
          name: colName,
          canvasType: cSig.typeSql,
          dbType: dSig.typeSql,
          details: differences,
        });
        mismatchesCount += 1;
      }
    }

    const onlyInDbColumns = [];
    for (const dCol of dbObjCols) {
      if (!canvasColNames.has(dCol.column_name.toLowerCase())) {
        const dSig = getNormalizedDbColumnSignature(dCol);
        onlyInDbColumns.push({
          name: dCol.column_name,
          typeSql: dSig.typeSql,
        });
        onlyInDbColumnsCount += 1;
      }
    }

    results.push({
      key,
      schemaName,
      tableName,
      fullName,
      status:
        addedColumnsInCanvas.length > 0 ||
        columnMismatches.length > 0 ||
        onlyInDbColumns.length > 0
          ? 'modified'
          : 'in_sync',
      canvasColumnCount: canvasCols.length,
      dbColumnCount: dbObjCols.length,
      addedColumnsInCanvas,
      onlyInDbColumns,
      columnMismatches,
      missingFksInDb: [],
      dbObjectId: dbTable.object_id,
    });
  }

  // Tuvalde tanımlı FK ilişkilerini kontrol et
  const resultByKey = new Map(results.map((r) => [r.key, r]));
  for (const rel of canvasRelations) {
    if (rel.cardinality === 'N:M') continue;
    const srcTable = canvasTableById.get(rel.sourceTableId);
    const tgtTable = canvasTableById.get(rel.targetTableId);
    if (!srcTable || !tgtTable) continue;

    const srcCol = srcTable.columns?.find((c) => c.id === rel.sourceColumnId);
    const tgtCol = tgtTable.columns?.find((c) => c.id === rel.targetColumnId);
    if (!srcCol || !tgtCol) continue;

    const srcKey = `${srcTable.schemaName.toLowerCase()}.${srcTable.rawTableName.toLowerCase()}`;
    const entry = resultByKey.get(srcKey);
    if (!entry) continue;

    const hasFkInDb =
      entry.dbObjectId &&
      dbFkColsByObjId.get(entry.dbObjectId)?.has(String(srcCol.name || '').trim().toLowerCase());

    if (!hasFkInDb) {
      entry.missingFksInDb.push({
        columnName: srcCol.name,
        targetTable: `${tgtTable.schemaName}.${tgtTable.rawTableName}`,
        targetColumn: tgtCol.name,
      });
      if (entry.status === 'in_sync') {
        entry.status = 'modified';
      }
      missingFksCount += 1;
    }
  }

  for (const r of results) {
    if (r.status === 'modified') {
      updatedTablesCount += 1;
    }
    delete r.dbObjectId;
  }

  for (const dbTable of dbTables) {
    const fullName = `${dbTable.schema_name}.${dbTable.table_name}`;
    const key = fullName.toLowerCase();
    if (canvasTableByKey.has(key)) continue;

    onlyInDbTablesCount += 1;
    const dbObjCols = dbColsByObjId.get(dbTable.object_id) || [];
    results.push({
      key,
      schemaName: dbTable.schema_name,
      tableName: dbTable.table_name,
      fullName,
      status: 'only_in_db',
      canvasColumnCount: 0,
      dbColumnCount: dbObjCols.length,
      addedColumnsInCanvas: [],
      onlyInDbColumns: dbObjCols.map((d) => ({
        name: d.column_name,
        typeSql: getNormalizedDbColumnSignature(d).typeSql,
      })),
      columnMismatches: [],
      missingFksInDb: [],
    });
  }

  const isInSync =
    newTablesCount === 0 &&
    updatedTablesCount === 0 &&
    onlyInDbTablesCount === 0 &&
    missingFksCount === 0;

  return {
    summary: {
      newTablesCount,
      updatedTablesCount,
      newColumnsCount,
      missingFksCount,
      mismatchesCount,
      onlyInDbTablesCount,
      onlyInDbColumnsCount,
      isInSync,
    },
    tables: results,
  };
}
