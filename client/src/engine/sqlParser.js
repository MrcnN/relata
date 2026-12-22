import { autoLayoutTables } from '../store/autoLayout.js';
import { createColumn, createTable } from '../store/schemaConstants.js';

function stripSqlComments(sql) {
  let result = '';
  let i = 0;
  let inSingle = false;
  let inDouble = false;
  let inBacktick = false;
  let inBrackets = false;

  while (i < sql.length) {
    const ch = sql[i];
    const next = sql[i + 1];

    if (!inSingle && !inDouble && !inBacktick && !inBrackets) {
      if (ch === '-' && next === '-') {
        while (i < sql.length && sql[i] !== '\n') i += 1;
        continue;
      }
      if (ch === '/' && next === '*') {
        i += 2;
        while (i < sql.length && !(sql[i] === '*' && sql[i + 1] === '/')) i += 1;
        i += 2;
        result += ' ';
        continue;
      }
    }

    if (ch === "'" && !inDouble && !inBacktick && !inBrackets) {
      inSingle = !inSingle;
    } else if (ch === '"' && !inSingle && !inBacktick && !inBrackets) {
      inDouble = !inDouble;
    } else if (ch === '`' && !inSingle && !inDouble && !inBrackets) {
      inBacktick = !inBacktick;
    } else if (ch === '[' && !inSingle && !inDouble && !inBacktick) {
      inBrackets = true;
    } else if (ch === ']' && inBrackets) {
      inBrackets = false;
    }

    result += ch;
    i += 1;
  }
  return result;
}

function splitTopLevel(text, delimiter) {
  const parts = [];
  let current = '';
  let depth = 0;
  let inSingle = false;
  let inDouble = false;
  let inBacktick = false;
  let inBrackets = false;

  for (let i = 0; i < text.length; i += 1) {
    const ch = text[i];

    if (ch === "'" && !inDouble && !inBacktick && !inBrackets) {
      inSingle = !inSingle;
    } else if (ch === '"' && !inSingle && !inBacktick && !inBrackets) {
      inDouble = !inDouble;
    } else if (ch === '`' && !inSingle && !inDouble && !inBrackets) {
      inBacktick = !inBacktick;
    } else if (ch === '[' && !inSingle && !inDouble && !inBacktick) {
      inBrackets = true;
    } else if (ch === ']' && inBrackets) {
      inBrackets = false;
    } else if (!inSingle && !inDouble && !inBacktick && !inBrackets) {
      if (ch === '(') depth += 1;
      else if (ch === ')' && depth > 0) depth -= 1;
      else if (ch === delimiter && depth === 0) {
        if (current.trim()) parts.push(current.trim());
        current = '';
        continue;
      }
    }

    current += ch;
  }

  if (current.trim()) parts.push(current.trim());
  return parts;
}

function unquoteIdentifier(raw) {
  const trimmed = String(raw || '').trim();
  const withoutSchema = trimmed.includes('.') ? trimmed.split('.').pop().trim() : trimmed;
  if (
    (withoutSchema.startsWith('"') && withoutSchema.endsWith('"')) ||
    (withoutSchema.startsWith('`') && withoutSchema.endsWith('`'))
  ) {
    return withoutSchema.slice(1, -1).replace(/""/g, '"').replace(/``/g, '`');
  }
  if (withoutSchema.startsWith('[') && withoutSchema.endsWith(']')) {
    return withoutSchema.slice(1, -1).replace(/\]\]/g, ']');
  }
  return withoutSchema;
}

function mapParsedType(rawTypeName, rawParam) {
  const upper = rawTypeName.toUpperCase();
  const param = (rawParam || '').trim();

  if (upper === 'SERIAL') return { type: 'INT', typeParam: '', isAutoIncrement: true };
  if (upper === 'BIGSERIAL') return { type: 'BIGINT', typeParam: '', isAutoIncrement: true };
  if (upper === 'INTEGER' || upper === 'INT4' || upper === 'SMALLINT' || upper === 'INT') {
    return { type: 'INT', typeParam: '', isAutoIncrement: false };
  }
  if (upper === 'BIGINT' || upper === 'INT8') {
    return { type: 'BIGINT', typeParam: '', isAutoIncrement: false };
  }
  if (upper === 'TINYINT' && param === '1') {
    return { type: 'BOOLEAN', typeParam: '', isAutoIncrement: false };
  }
  if (upper === 'BOOL' || upper === 'BOOLEAN' || upper === 'BIT') {
    return { type: 'BOOLEAN', typeParam: '', isAutoIncrement: false };
  }
  if (upper === 'CHAR' && param === '36') {
    return { type: 'UUID', typeParam: '', isAutoIncrement: false };
  }
  if (upper === 'UUID' || upper === 'UNIQUEIDENTIFIER') {
    return { type: 'UUID', typeParam: '', isAutoIncrement: false };
  }
  if (
    (upper === 'NVARCHAR' || upper === 'VARCHAR') &&
    param.toUpperCase() === 'MAX'
  ) {
    return { type: 'TEXT', typeParam: '', isAutoIncrement: false };
  }
  if (upper === 'VARCHAR' || upper === 'CHARACTER VARYING' || upper === 'NVARCHAR' || upper === 'CHAR') {
    return { type: 'VARCHAR', typeParam: param || '255', isAutoIncrement: false };
  }
  if (upper === 'TEXT' || upper === 'NTEXT') {
    return { type: 'TEXT', typeParam: '', isAutoIncrement: false };
  }
  if (upper === 'DECIMAL' || upper === 'NUMERIC') {
    return { type: 'DECIMAL', typeParam: param || '10,2', isAutoIncrement: false };
  }
  if (
    upper === 'TIMESTAMPTZ' ||
    upper === 'TIMESTAMP' ||
    upper === 'DATETIME' ||
    upper === 'DATETIME2' ||
    upper === 'DATETIMEOFFSET' ||
    upper === 'SMALLDATETIME' ||
    upper === 'DATE'
  ) {
    return { type: 'TIMESTAMP', typeParam: '', isAutoIncrement: false };
  }
  if (upper === 'JSONB' || upper === 'JSON') {
    return { type: 'JSONB', typeParam: '', isAutoIncrement: false };
  }

  return { type: 'VARCHAR', typeParam: param || '255', isAutoIncrement: false };
}

function extractFkActions(clause) {
  const onDeleteMatch = clause.match(/ON\s+DELETE\s+(CASCADE|SET\s+NULL|RESTRICT|NO\s+ACTION)/i);
  const onUpdateMatch = clause.match(/ON\s+UPDATE\s+(CASCADE|SET\s+NULL|RESTRICT|NO\s+ACTION)/i);
  return {
    onDelete: onDeleteMatch ? onDeleteMatch[1].toUpperCase().replace(/\s+/g, ' ') : 'NO ACTION',
    onUpdate: onUpdateMatch ? onUpdateMatch[1].toUpperCase().replace(/\s+/g, ' ') : 'NO ACTION',
  };
}

function extractDefaultExpr(rest) {
  const match = rest.match(/\bDEFAULT\s+((?:'[^']*')|(?:[A-Za-z_][A-Za-z0-9_]*\([^)]*\))|(?:[^\s,]+))/i);
  return match ? match[1].trim() : '';
}

function parseColumnLine(entry, tableName, pendingRelations) {
  const nameMatch = entry.match(/^("[^"]+"|`[^`]+`|\[[^\]]+\]|[A-Za-z_][A-Za-z0-9_$]*)\s+([\s\S]+)$/);
  if (!nameMatch) return null;

  const colName = unquoteIdentifier(nameMatch[1]);
  let rest = nameMatch[2].trim();

  // CHARACTER VARYING veya TIMESTAMP WITH TIME ZONE gibi çok kelimeli tipleri yakala
  let rawType = '';
  let rawParam = '';
  const multiMatch = rest.match(
    /^(CHARACTER\s+VARYING|TIMESTAMP\s+(?:WITH|WITHOUT)\s+TIME\s+ZONE|DOUBLE\s+PRECISION)\s*(?:\(([^)]+)\))?\s*([\s\S]*)$/i
  );

  if (multiMatch) {
    const normalizedMulti = multiMatch[1].replace(/\s+/g, ' ').toUpperCase();
    rawType = normalizedMulti.startsWith('TIMESTAMP')
      ? 'TIMESTAMP'
      : normalizedMulti === 'CHARACTER VARYING'
        ? 'VARCHAR'
        : 'DECIMAL';
    rawParam = multiMatch[2] || '';
    rest = multiMatch[3] || '';
  } else {
    const typeMatch = rest.match(/^([A-Za-z_][A-Za-z0-9_]*)\s*(?:\(([^)]+)\))?\s*([\s\S]*)$/);
    if (!typeMatch) return null;
    rawType = typeMatch[1];
    rawParam = typeMatch[2] || '';
    rest = typeMatch[3] || '';
  }

  const mapped = mapParsedType(rawType, rawParam);
  const isPk = /\bPRIMARY\s+KEY\b/i.test(rest);
  const isNotNull = isPk || /\bNOT\s+NULL\b/i.test(rest);
  const isUnique = /\bUNIQUE\b/i.test(rest);
  const isAutoIncrement =
    mapped.isAutoIncrement ||
    /\bAUTO_INCREMENT\b/i.test(rest) ||
    /\bIDENTITY(?:\s*\(\s*\d+\s*,\s*\d+\s*\))?/i.test(rest) ||
    /\bGENERATED\s+(?:ALWAYS|BY\s+DEFAULT)\s+AS\s+IDENTITY\b/i.test(rest);
  const defaultValue = extractDefaultExpr(rest);

  const inlineRefMatch = rest.match(
    /\bREFERENCES\s+([^\s(]+)\s*\(\s*([^)]+)\s*\)([\s\S]*)$/i
  );

  let isFk = false;
  if (inlineRefMatch) {
    isFk = true;
    const targetTableName = unquoteIdentifier(inlineRefMatch[1]);
    const targetColName = unquoteIdentifier(inlineRefMatch[2]);
    const actions = extractFkActions(inlineRefMatch[3] || '');
    pendingRelations.push({
      sourceTableName: tableName,
      sourceColName: colName,
      targetTableName,
      targetColName,
      ...actions,
    });
  }

  return createColumn({
    name: colName,
    type: mapped.type,
    typeParam: mapped.typeParam,
    isPk,
    isFk,
    isUnique,
    isNotNull,
    isAutoIncrement,
    defaultValue,
  });
}

function parseTableConstraint(entry, tableName, columns, pendingRelations) {
  const upper = entry.toUpperCase();

  if (/^(?:CONSTRAINT\s+\S+\s+)?PRIMARY\s+KEY\s*\(([^)]+)\)/i.test(entry)) {
    const match = entry.match(/PRIMARY\s+KEY\s*\(([^)]+)\)/i);
    const pkCols = match[1].split(',').map((c) => unquoteIdentifier(c).toLowerCase());
    for (const col of columns) {
      if (pkCols.includes(col.name.toLowerCase())) {
        col.isPk = true;
        col.isNotNull = true;
      }
    }
    return true;
  }

  if (/^(?:CONSTRAINT\s+\S+\s+)?UNIQUE(?:\s+KEY|\s+INDEX)?(?:\s+\S+)?\s*\(([^)]+)\)/i.test(entry)) {
    const match = entry.match(/\(([^)]+)\)/);
    if (match) {
      const uqCols = match[1].split(',').map((c) => unquoteIdentifier(c).toLowerCase());
      if (uqCols.length === 1) {
        const target = columns.find((c) => c.name.toLowerCase() === uqCols[0]);
        if (target) target.isUnique = true;
      }
    }
    return true;
  }

  if (/^(?:CONSTRAINT\s+\S+\s+)?FOREIGN\s+KEY\s*\(([^)]+)\)\s*REFERENCES\s+([^\s(]+)\s*\(\s*([^)]+)\s*\)/i.test(entry)) {
    const match = entry.match(
      /FOREIGN\s+KEY\s*\(([^)]+)\)\s*REFERENCES\s+([^\s(]+)\s*\(\s*([^)]+)\s*\)([\s\S]*)$/i
    );
    if (match) {
      const sourceColName = unquoteIdentifier(match[1]);
      const targetTableName = unquoteIdentifier(match[2]);
      const targetColName = unquoteIdentifier(match[3]);
      const actions = extractFkActions(match[4] || '');
      const localCol = columns.find((c) => c.name.toLowerCase() === sourceColName.toLowerCase());
      if (localCol) localCol.isFk = true;

      pendingRelations.push({
        sourceTableName: tableName,
        sourceColName,
        targetTableName,
        targetColName,
        ...actions,
      });
    }
    return true;
  }

  if (/^(?:INDEX|KEY|CHECK|FULLTEXT|SPATIAL)\b/i.test(upper)) {
    const idxMatch = entry.match(/^(?:INDEX|KEY)\s+\S+\s*\(([^)]+)\)/i);
    if (idxMatch) {
      const idxCol = unquoteIdentifier(idxMatch[1].split(',')[0]).toLowerCase();
      const target = columns.find((c) => c.name.toLowerCase() === idxCol);
      if (target) target.isIndexed = true;
    }
    return true;
  }

  return false;
}

/**
 * Temel CREATE TABLE / ALTER TABLE / CREATE INDEX SQL DDL metnini Relata şema yapısına dönüştürür.
 * @param {string} sqlText
 */
export function parseSqlToSchema(sqlText) {
  if (!sqlText || !String(sqlText).trim()) {
    throw new Error('SQL metni boş olamaz.');
  }

  const cleaned = stripSqlComments(String(sqlText)).replace(/^\s*GO\s*$/gim, ';');
  const statements = splitTopLevel(cleaned, ';');

  const tables = [];
  const pendingRelations = [];
  const pendingIndexes = [];
  const warnings = [];

  for (const stmt of statements) {
    const createMatch = stmt.match(
      /^CREATE\s+TABLE\s+(?:IF\s+NOT\s+EXISTS\s+)?([^\s(]+)\s*\(([\s\S]+)\)(?:\s*[^;]*)?$/i
    );

    if (createMatch) {
      const tableName = unquoteIdentifier(createMatch[1]);
      const body = createMatch[2];
      const entries = splitTopLevel(body, ',');
      const columns = [];
      const tableConstraints = [];

      for (const entry of entries) {
        if (/^(?:CONSTRAINT|PRIMARY\s+KEY|FOREIGN\s+KEY|UNIQUE|INDEX|KEY|CHECK)\b/i.test(entry)) {
          tableConstraints.push(entry);
        } else {
          const parsedCol = parseColumnLine(entry, tableName, pendingRelations);
          if (parsedCol) {
            columns.push(parsedCol);
          } else {
            warnings.push(`"${tableName}" içindeki ifade ayrıştırılamadı: ${entry}`);
          }
        }
      }

      for (const constraint of tableConstraints) {
        parseTableConstraint(constraint, tableName, columns, pendingRelations);
      }

      tables.push(
        createTable({
          name: tableName,
          accent: 'navy',
          position: { x: 80, y: 80 },
          columns,
        })
      );
      continue;
    }

    const alterFkMatch = stmt.match(
      /^ALTER\s+TABLE\s+([^\s]+)\s+ADD\s+(?:CONSTRAINT\s+\S+\s+)?FOREIGN\s+KEY\s*\(([^)]+)\)\s*REFERENCES\s+([^\s(]+)\s*\(\s*([^)]+)\s*\)([\s\S]*)$/i
    );
    if (alterFkMatch) {
      pendingRelations.push({
        sourceTableName: unquoteIdentifier(alterFkMatch[1]),
        sourceColName: unquoteIdentifier(alterFkMatch[2]),
        targetTableName: unquoteIdentifier(alterFkMatch[3]),
        targetColName: unquoteIdentifier(alterFkMatch[4]),
        ...extractFkActions(alterFkMatch[5] || ''),
      });
      continue;
    }

    const indexMatch = stmt.match(
      /^CREATE\s+(UNIQUE\s+)?INDEX\s+(?:IF\s+NOT\s+EXISTS\s+)?[^\s]+\s+ON\s+([^\s(]+)\s*\(([^)]+)\)/i
    );
    if (indexMatch) {
      pendingIndexes.push({
        isUnique: Boolean(indexMatch[1]),
        tableName: unquoteIdentifier(indexMatch[2]),
        colName: unquoteIdentifier(indexMatch[3].split(',')[0]),
      });
    }
  }

  if (tables.length === 0) {
    throw new Error('Geçerli bir CREATE TABLE ifadesi bulunamadı.');
  }

  const tableByLowerName = new Map(tables.map((t) => [t.name.toLowerCase(), t]));

  for (const idx of pendingIndexes) {
    const targetTable = tableByLowerName.get(idx.tableName.toLowerCase());
    const targetCol = targetTable?.columns.find(
      (c) => c.name.toLowerCase() === idx.colName.toLowerCase()
    );
    if (targetCol) {
      if (idx.isUnique) targetCol.isUnique = true;
      else targetCol.isIndexed = true;
    }
  }

  const relations = [];
  for (const pending of pendingRelations) {
    const srcTable = tableByLowerName.get(pending.sourceTableName.toLowerCase());
    const tgtTable = tableByLowerName.get(pending.targetTableName.toLowerCase());
    const srcCol = srcTable?.columns.find(
      (c) => c.name.toLowerCase() === pending.sourceColName.toLowerCase()
    );
    const tgtCol = tgtTable?.columns.find(
      (c) => c.name.toLowerCase() === pending.targetColName.toLowerCase()
    );

    if (!srcTable || !tgtTable || !srcCol || !tgtCol) {
      warnings.push(
        `FK bağlantısı çözümlenemedi: ${pending.sourceTableName}.${pending.sourceColName} -> ${pending.targetTableName}.${pending.targetColName}`
      );
      continue;
    }

    srcCol.isFk = true;
    relations.push({
      id: crypto.randomUUID(),
      sourceTableId: srcTable.id,
      sourceColumnId: srcCol.id,
      targetTableId: tgtTable.id,
      targetColumnId: tgtCol.id,
      cardinality: srcCol.isUnique ? '1:1' : '1:N',
      onDelete: pending.onDelete,
      onUpdate: pending.onUpdate,
    });
  }

  const laidOutTables = autoLayoutTables(tables, relations);
  return { tables: laidOutTables, relations, warnings };
}
