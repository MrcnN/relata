const POSTGRES_TYPES = {
  INT: 'INTEGER',
  BIGINT: 'BIGINT',
  TEXT: 'TEXT',
  UUID: 'UUID',
  BOOLEAN: 'BOOLEAN',
  TIMESTAMP: 'TIMESTAMPTZ',
  JSONB: 'JSONB',
};

const MYSQL_TYPES = {
  INT: 'INT',
  BIGINT: 'BIGINT',
  TEXT: 'TEXT',
  UUID: 'CHAR(36)',
  BOOLEAN: 'BOOLEAN',
  TIMESTAMP: 'DATETIME',
  JSONB: 'JSON',
};

const TSQL_TYPES = {
  INT: 'INT',
  BIGINT: 'BIGINT',
  TEXT: 'NVARCHAR(MAX)',
  UUID: 'UNIQUEIDENTIFIER',
  BOOLEAN: 'BIT',
  TIMESTAMP: 'DATETIME2',
  JSONB: 'NVARCHAR(MAX)',
};

function normalizeDialect(dialect) {
  if (dialect === 'mysql') return 'mysql';
  if (dialect === 'tsql') return 'tsql';
  return 'postgres';
}

/**
 * Diyalekte göre tablo/kolon tanımlayıcısını güvenli biçimde tırnak içine alır.
 * @param {string} name
 * @param {'postgres'|'mysql'|'tsql'} dialect
 */
export function quoteIdentifier(name, dialect = 'postgres') {
  const safeName = String(name || '').trim() || 'unnamed';
  if (dialect === 'mysql') {
    return `\`${safeName.replace(/`/g, '``')}\``;
  }
  if (dialect === 'tsql') {
    return `[${safeName.replace(/\]/g, ']]')}]`;
  }
  return `"${safeName.replace(/"/g, '""')}"`;
}

/**
 * Kolon veri tipini hedef SQL diyalektine dönüştürür.
 * @param {object} col
 * @param {'postgres'|'mysql'|'tsql'} dialect
 */
export function mapColumnType(col, dialect = 'postgres') {
  const rawType = (col.type || 'VARCHAR').toUpperCase();
  const param = String(col.typeParam || '').trim();

  if (dialect === 'postgres' && col.isAutoIncrement) {
    if (rawType === 'INT') return 'SERIAL';
    if (rawType === 'BIGINT') return 'BIGSERIAL';
  }

  if (rawType === 'VARCHAR') {
    return dialect === 'tsql' ? `NVARCHAR(${param || '255'})` : `VARCHAR(${param || '255'})`;
  }

  if (rawType === 'DECIMAL') {
    return `DECIMAL(${param || '10,2'})`;
  }

  const typeMap =
    dialect === 'mysql' ? MYSQL_TYPES : dialect === 'tsql' ? TSQL_TYPES : POSTGRES_TYPES;
  return typeMap[rawType] || rawType;
}

function formatDefaultValue(col, dialect) {
  const raw = String(col.defaultValue || '').trim();
  if (!raw) return '';

  if (dialect === 'mysql' && /^now\(\)$/i.test(raw)) {
    return 'CURRENT_TIMESTAMP';
  }
  if (dialect === 'postgres' && /^current_timestamp$/i.test(raw)) {
    return 'NOW()';
  }
  if (dialect === 'tsql') {
    if (/^(?:now\(\)|current_timestamp)$/i.test(raw)) return 'SYSUTCDATETIME()';
    if (/^true$/i.test(raw)) return '1';
    if (/^false$/i.test(raw)) return '0';
  }
  return raw;
}

/**
 * FK bağımlılıklarına göre tabloları topolojik sıraya dizer.
 * Döngü tespit edilen ilişkileri tespit edip `deferredRelations` olarak ayırır.
 */
function orderTablesAndSplitCyclicRelations(tables, validFkRelations) {
  const tableMap = new Map(tables.map((t) => [t.id, t]));
  const dependencies = new Map();
  const dependents = new Map();

  for (const table of tables) {
    dependencies.set(table.id, new Set());
    dependents.set(table.id, new Set());
  }

  for (const rel of validFkRelations) {
    if (rel.sourceTableId === rel.targetTableId) continue;
    if (!tableMap.has(rel.sourceTableId) || !tableMap.has(rel.targetTableId)) continue;
    dependencies.get(rel.sourceTableId).add(rel.targetTableId);
    dependents.get(rel.targetTableId).add(rel.sourceTableId);
  }

  const inDegree = new Map();
  const queue = [];

  for (const table of tables) {
    const deg = dependencies.get(table.id).size;
    inDegree.set(table.id, deg);
    if (deg === 0) queue.push(table);
  }

  const ordered = [];
  const placed = new Set();

  while (queue.length > 0) {
    const current = queue.shift();
    ordered.push(current);
    placed.add(current.id);

    for (const childId of dependents.get(current.id)) {
      const nextDeg = (inDegree.get(childId) || 0) - 1;
      inDegree.set(childId, nextDeg);
      if (nextDeg === 0) {
        const childTable = tableMap.get(childId);
        if (childTable) queue.push(childTable);
      }
    }
  }

  // Döngüye giren kalan tabloları orijinal sırasıyla ekle
  for (const table of tables) {
    if (!placed.has(table.id)) {
      ordered.push(table);
      placed.add(table.id);
    }
  }

  const orderIndex = new Map(ordered.map((t, idx) => [t.id, idx]));
  const inlineByTable = new Map(ordered.map((t) => [t.id, []]));
  const deferredRelations = [];

  for (const rel of validFkRelations) {
    const srcIdx = orderIndex.get(rel.sourceTableId);
    const tgtIdx = orderIndex.get(rel.targetTableId);
    if (srcIdx === undefined || tgtIdx === undefined) continue;

    // Kendine referans veya döngüsel/ileri referans ise ALTER TABLE bloğuna ayır
    if (tgtIdx >= srcIdx) {
      deferredRelations.push(rel);
    } else {
      inlineByTable.get(rel.sourceTableId).push(rel);
    }
  }

  return { orderedTables: ordered, inlineByTable, deferredRelations };
}

function buildForeignKeyClause(rel, tableMap, dialect) {
  const sourceTable = tableMap.get(rel.sourceTableId);
  const targetTable = tableMap.get(rel.targetTableId);
  const sourceCol = sourceTable?.columns.find((c) => c.id === rel.sourceColumnId);
  const targetCol = targetTable?.columns.find((c) => c.id === rel.targetColumnId);
  if (!sourceTable || !targetTable || !sourceCol || !targetCol) return null;

  const constraintName = quoteIdentifier(`fk_${sourceTable.name}_${sourceCol.name}`, dialect);
  const fkColQuoted = quoteIdentifier(sourceCol.name, dialect);
  const refTableQuoted = quoteIdentifier(targetTable.name, dialect);
  const refColQuoted = quoteIdentifier(targetCol.name, dialect);

  const clauses = [
    `CONSTRAINT ${constraintName} FOREIGN KEY (${fkColQuoted}) REFERENCES ${refTableQuoted} (${refColQuoted})`,
  ];

  if (rel.onDelete && rel.onDelete !== 'NO ACTION') {
    if (!(dialect === 'tsql' && rel.onDelete === 'RESTRICT')) {
      clauses.push(`ON DELETE ${rel.onDelete}`);
    }
  }
  if (rel.onUpdate && rel.onUpdate !== 'NO ACTION') {
    if (!(dialect === 'tsql' && rel.onUpdate === 'RESTRICT')) {
      clauses.push(`ON UPDATE ${rel.onUpdate}`);
    }
  }

  return clauses.join(' ');
}

function buildColumnDefinition(col, isSinglePk, dialect) {
  const parts = [
    quoteIdentifier(col.name, dialect),
    mapColumnType(col, dialect),
  ];

  if (dialect === 'tsql' && col.isAutoIncrement && (col.type === 'INT' || col.type === 'BIGINT')) {
    parts.push('IDENTITY(1,1)');
  }

  if (col.isNotNull || col.isPk) {
    parts.push('NOT NULL');
  }

  if (dialect === 'mysql' && col.isAutoIncrement && (col.type === 'INT' || col.type === 'BIGINT')) {
    parts.push('AUTO_INCREMENT');
  }

  if (isSinglePk && col.isPk) {
    parts.push('PRIMARY KEY');
  }

  if (col.isUnique && !col.isPk) {
    parts.push('UNIQUE');
  }

  const isAutoIncId =
    (dialect === 'postgres' || dialect === 'tsql') &&
    col.isAutoIncrement &&
    (col.type === 'INT' || col.type === 'BIGINT');
  const defaultExpr = isAutoIncId ? '' : formatDefaultValue(col, dialect);
  if (defaultExpr) {
    parts.push(`DEFAULT ${defaultExpr}`);
  }

  return parts.join(' ');
}

/**
 * Verilen tablolar ve ilişkilerden hedef SQL diyalektine uygun tam DDL scripti üretir.
 * @param {Array} tables
 * @param {Array} relations
 * @param {'postgres'|'mysql'|'tsql'} [dialect='postgres']
 * @returns {string}
 */
export function generateSql(tables = [], relations = [], dialect = 'postgres') {
  const targetDialect = normalizeDialect(dialect);
  const dialectLabel =
    targetDialect === 'mysql'
      ? 'MySQL'
      : targetDialect === 'tsql'
        ? 'T-SQL (SQL Server)'
        : 'PostgreSQL';

  if (!tables.length) {
    return `-- Relata SQL Çıktısı (${dialectLabel})\n-- Tuvalde henüz tablo bulunmuyor.`;
  }

  const tableMap = new Map(tables.map((t) => [t.id, t]));
  const columnExists = (tableId, colId) =>
    Boolean(tableMap.get(tableId)?.columns.some((c) => c.id === colId));

  const manyToManyWarnings = [];
  const validFkRelations = [];

  for (const rel of relations) {
    const srcOk = columnExists(rel.sourceTableId, rel.sourceColumnId);
    const tgtOk = columnExists(rel.targetTableId, rel.targetColumnId);
    if (!srcOk || !tgtOk) continue;

    if (rel.cardinality === 'N:M') {
      const srcName = tableMap.get(rel.sourceTableId)?.name || 'tablo_a';
      const tgtName = tableMap.get(rel.targetTableId)?.name || 'tablo_b';
      manyToManyWarnings.push(
        `-- UYARI: "${srcName}" <-> "${tgtName}" N:M ilişkisi için ara tablo (junction table) oluşturulmalıdır.`
      );
      continue;
    }

    validFkRelations.push(rel);
  }

  const { orderedTables, inlineByTable, deferredRelations } = orderTablesAndSplitCyclicRelations(
    tables,
    validFkRelations
  );

  const blocks = [`-- Relata SQL Çıktısı (${dialectLabel})`];
  if (manyToManyWarnings.length > 0) {
    blocks.push(manyToManyWarnings.join('\n'));
  }

  const indexStatements = [];

  for (const table of orderedTables) {
    const pkColumns = table.columns.filter((c) => c.isPk);
    const isSinglePk = pkColumns.length === 1;
    const lines = table.columns.map((col) => `  ${buildColumnDefinition(col, isSinglePk, targetDialect)}`);

    if (pkColumns.length > 1) {
      const pkColsQuoted = pkColumns.map((c) => quoteIdentifier(c.name, targetDialect)).join(', ');
      const pkName = quoteIdentifier(`pk_${table.name}`, targetDialect);
      lines.push(`  CONSTRAINT ${pkName} PRIMARY KEY (${pkColsQuoted})`);
    }

    const inlineFks = inlineByTable.get(table.id) || [];
    for (const rel of inlineFks) {
      if (rel.cardinality === '1:1') {
        const fkCol = table.columns.find((c) => c.id === rel.sourceColumnId);
        if (fkCol && !fkCol.isPk && !fkCol.isUnique) {
          const uqName = quoteIdentifier(`uq_${table.name}_${fkCol.name}`, targetDialect);
          const fkQuoted = quoteIdentifier(fkCol.name, targetDialect);
          lines.push(`  CONSTRAINT ${uqName} UNIQUE (${fkQuoted})`);
        }
      }

      const fkClause = buildForeignKeyClause(rel, tableMap, targetDialect);
      if (fkClause) {
        lines.push(`  ${fkClause}`);
      }
    }

    const tableQuoted = quoteIdentifier(table.name, targetDialect);
    blocks.push(`CREATE TABLE ${tableQuoted} (\n${lines.join(',\n')}\n);`);

    for (const col of table.columns) {
      if (col.isIndexed && !col.isPk && !col.isUnique) {
        const idxName = quoteIdentifier(`idx_${table.name}_${col.name}`, targetDialect);
        const colQuoted = quoteIdentifier(col.name, targetDialect);
        indexStatements.push(`CREATE INDEX ${idxName} ON ${tableQuoted} (${colQuoted});`);
      }
    }
  }

  if (deferredRelations.length > 0) {
    const alterLines = ['-- Döngüsel / kendine referanslı Foreign Key tanımları'];
    for (const rel of deferredRelations) {
      const srcTable = tableMap.get(rel.sourceTableId);
      const fkClause = buildForeignKeyClause(rel, tableMap, targetDialect);
      if (srcTable && fkClause) {
        const srcQuoted = quoteIdentifier(srcTable.name, targetDialect);
        if (rel.cardinality === '1:1') {
          const fkCol = srcTable.columns.find((c) => c.id === rel.sourceColumnId);
          if (fkCol && !fkCol.isPk && !fkCol.isUnique) {
            const uqName = quoteIdentifier(`uq_${srcTable.name}_${fkCol.name}`, targetDialect);
            alterLines.push(
              `ALTER TABLE ${srcQuoted} ADD CONSTRAINT ${uqName} UNIQUE (${quoteIdentifier(fkCol.name, targetDialect)});`
            );
          }
        }
        alterLines.push(`ALTER TABLE ${srcQuoted} ADD ${fkClause};`);
      }
    }
    blocks.push(alterLines.join('\n'));
  }

  if (indexStatements.length > 0) {
    blocks.push(indexStatements.join('\n'));
  }

  return blocks.join('\n\n');
}
