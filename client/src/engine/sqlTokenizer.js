const KEYWORDS = new Set([
  'CREATE',
  'TABLE',
  'INDEX',
  'ALTER',
  'ADD',
  'CONSTRAINT',
  'PRIMARY',
  'KEY',
  'FOREIGN',
  'REFERENCES',
  'UNIQUE',
  'NOT',
  'NULL',
  'DEFAULT',
  'ON',
  'DELETE',
  'UPDATE',
  'CASCADE',
  'RESTRICT',
  'SET',
  'NO',
  'ACTION',
  'AUTO_INCREMENT',
  'IDENTITY',
  'IF',
  'EXISTS',
  'GO',
]);

const DATA_TYPES = new Set([
  'INT',
  'INTEGER',
  'BIGINT',
  'SERIAL',
  'BIGSERIAL',
  'VARCHAR',
  'NVARCHAR',
  'MAX',
  'TEXT',
  'UUID',
  'UNIQUEIDENTIFIER',
  'CHAR',
  'BOOLEAN',
  'BIT',
  'DECIMAL',
  'TIMESTAMP',
  'TIMESTAMPTZ',
  'DATETIME',
  'DATETIME2',
  'JSON',
  'JSONB',
  'NOW',
  'CURRENT_TIMESTAMP',
  'SYSUTCDATETIME',
  'GETDATE',
  'NEWID',
]);

const TOKEN_REGEX =
  /(--[^\n]*|'(?:''|[^'])*'|"(?:""|[^"])*"|`(?:``|[^`])*`|\[(?:[^\]]|\]\])*\]|\b\d+(?:\.\d+)?\b|\b[A-Za-z_][A-Za-z0-9_]*\b|[(),.;]|\s+|.)/g;

/**
 * SQL metnini sözdizimi renklendirmesi için hafif token dizisine böler.
 * @param {string} sql
 */
export function tokenizeSql(sql) {
  const tokens = [];
  if (!sql) return tokens;

  let match;
  TOKEN_REGEX.lastIndex = 0;

  while ((match = TOKEN_REGEX.exec(sql)) !== null) {
    const value = match[0];

    if (value.startsWith('--')) {
      tokens.push({ type: 'comment', value });
    } else if (value.startsWith("'")) {
      tokens.push({ type: 'string', value });
    } else if (value.startsWith('"') || value.startsWith('`') || value.startsWith('[')) {
      tokens.push({ type: 'identifier', value });
    } else if (/^\d/.test(value)) {
      tokens.push({ type: 'number', value });
    } else if (/^[A-Za-z_]/.test(value)) {
      const upper = value.toUpperCase();
      if (KEYWORDS.has(upper)) {
        tokens.push({ type: 'keyword', value });
      } else if (DATA_TYPES.has(upper)) {
        tokens.push({ type: 'datatype', value });
      } else {
        tokens.push({ type: 'plain', value });
      }
    } else if (/^[(),.;]$/.test(value)) {
      tokens.push({ type: 'punctuation', value });
    } else {
      tokens.push({ type: 'plain', value });
    }
  }

  return tokens;
}
