export const SYSTEM_DATABASES = new Set(['master', 'tempdb', 'model', 'msdb']);
export const SAFE_IDENTIFIER_RE = /^[A-Za-z_][A-Za-z0-9_$-]{0,127}$/;

const NON_TEXT_SEARCH_TYPES = new Set([
  'image',
  'varbinary',
  'binary',
  'timestamp',
  'rowversion',
  'xml',
  'geography',
  'geometry',
  'hierarchyid',
]);

const PROTECTED_RELATA_TABLES_RE = /\b(users|projects|project_snapshots|schema_migrations)\b/i;
const DANGEROUS_SQL_RE = /\b(xp_cmdshell|sp_configure|reconfigure|shutdown|openrowset|opendatasource)\b/i;
const MUTATING_SQL_RE = /\b(insert|update|delete|merge|alter|drop|truncate|create|exec|execute)\b/i;

export function escapeBracket(identifier) {
  return `[${String(identifier).replace(/\]/g, ']]')}]`;
}

export function createHttpError(statusCode, message) {
  const err = new Error(message);
  err.statusCode = statusCode;
  return err;
}

export function normalizeConnection(raw = {}) {
  return {
    server: String(raw?.server || process.env.DB_SERVER || 'localhost').trim() || 'localhost',
    authType: raw?.authType === 'sql' ? 'sql' : 'windows',
    user: String(raw?.user || ''),
    password: String(raw?.password || ''),
    port: Number(raw?.port) || 1433,
  };
}

export function isSearchableColumnType(dataType) {
  return !NON_TEXT_SEARCH_TYPES.has(String(dataType || '').toLowerCase());
}

export function escapeSqlLikePattern(text) {
  return String(text || '').replace(/[\\%_\[]/g, (ch) => `\\${ch}`);
}

export function splitSqlBatches(sqlText) {
  return String(sqlText || '')
    .split(/^\s*GO\s*;?\s*$/gim)
    .map((chunk) => chunk.trim())
    .filter(Boolean);
}

export function assertSafeUserQuery(dbName, batches) {
  const lowerDb = String(dbName || '').toLowerCase();

  for (const batch of batches) {
    if (DANGEROUS_SQL_RE.test(batch)) {
      throw createHttpError(
        403,
        'Güvenlik politikası gereği sunucu seviyesi yönetici komutları sorgu konsolunda çalıştırılamaz.'
      );
    }

    if (SYSTEM_DATABASES.has(lowerDb) && MUTATING_SQL_RE.test(batch)) {
      throw createHttpError(
        403,
        'Sistem veritabanları (master, model, msdb, tempdb) üzerinde değiştirici komut çalıştırılamaz.'
      );
    }

    if (
      lowerDb === 'relata' &&
      MUTATING_SQL_RE.test(batch) &&
      PROTECTED_RELATA_TABLES_RE.test(batch)
    ) {
      throw createHttpError(
        403,
        'Relata dahili sistem tabloları sorgu konsolundan değiştirilemez.'
      );
    }
  }
}

export function mapSqlServerTypeToRelata(row) {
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

export function cleanDefaultDefinition(def) {
  if (!def) return '';
  let text = String(def).trim();
  while (text.startsWith('(') && text.endsWith(')')) {
    const inner = text.slice(1, -1).trim();
    if (!inner) break;
    text = inner;
  }
  return text;
}

export function mapFkAction(desc) {
  const upper = String(desc || 'NO_ACTION').toUpperCase();
  if (upper === 'CASCADE') return 'CASCADE';
  if (upper === 'SET_NULL') return 'SET NULL';
  return 'NO ACTION';
}

export function mapTsqlAction(action) {
  const upper = String(action || 'NO ACTION').toUpperCase().trim();
  if (upper === 'CASCADE' || upper === 'SET NULL' || upper === 'SET DEFAULT') {
    return upper;
  }
  return 'NO ACTION';
}

export function parseValueForSqlType(rawVal, rawType) {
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

export function mapRelataColumnTypeToTsql(col) {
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

export function sanitizeTsqlDefault(col) {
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

export function splitSchemaAndTable(table) {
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

export function buildTsqlColumnClause(col, isSinglePk, forceNullableForAlter = false) {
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

export function sortTablesByFkDependencies(tables, relations) {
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

export function serializeQueryRecordset(recordset, maxRows = 200) {
  const totalRows = Array.isArray(recordset) ? recordset.length : 0;
  const rows = Array.isArray(recordset) ? recordset.slice(0, maxRows) : [];
  let columns = [];

  if (rows.length > 0) {
    columns = Object.keys(rows[0]);
  } else if (recordset?.columns && typeof recordset.columns === 'object') {
    columns = Object.keys(recordset.columns);
  }

  return {
    columns,
    rows,
    totalRows,
    truncated: totalRows > maxRows,
  };
}
