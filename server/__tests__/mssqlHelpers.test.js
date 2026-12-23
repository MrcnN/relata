import assert from 'node:assert/strict';
import test from 'node:test';
import {
  assertSafeUserQuery,
  cleanDefaultDefinition,
  escapeBracket,
  escapeSqlLikePattern,
  isSearchableColumnType,
  mapRelataColumnTypeToTsql,
  mapSqlServerTypeToRelata,
  parseValueForSqlType,
  sanitizeTsqlDefault,
  serializeQueryRecordset,
  sortTablesByFkDependencies,
  splitSchemaAndTable,
  splitSqlBatches,
} from '../utils/mssqlHelpers.js';

test('escapeBracket escapes closing brackets safely', () => {
  assert.equal(escapeBracket('Musteriler'), '[Musteriler]');
  assert.equal(escapeBracket('bad]name'), '[bad]]name]');
});

test('escapeSqlLikePattern escapes SQL wildcard tokens literally', () => {
  assert.equal(escapeSqlLikePattern('50%_user[1]'), '50\\%\\_user\\[1]');
});

test('isSearchableColumnType excludes binary/xml/spatial types', () => {
  assert.equal(isSearchableColumnType('nvarchar'), true);
  assert.equal(isSearchableColumnType('int'), true);
  assert.equal(isSearchableColumnType('varbinary'), false);
  assert.equal(isSearchableColumnType('timestamp'), false);
});

test('splitSqlBatches splits T-SQL GO batches cleanly', () => {
  const sql = `
    SELECT 1;
    GO
    SELECT 2;
    go ;
  `;
  assert.deepEqual(splitSqlBatches(sql), ['SELECT 1;', 'SELECT 2;']);
});

test('assertSafeUserQuery blocks server admin and system table mutations while allowing user DB queries', () => {
  assert.throws(() => assertSafeUserQuery('test', ['EXEC xp_cmdshell "dir"']), { statusCode: 403 });
  assert.throws(() => assertSafeUserQuery('master', ['DROP TABLE foo']), { statusCode: 403 });
  assert.throws(() => assertSafeUserQuery('relata', ['DELETE FROM dbo.users']), {
    statusCode: 403,
  });

  assert.doesNotThrow(() => assertSafeUserQuery('master', ['SELECT name FROM sys.databases']));
  assert.doesNotThrow(() =>
    assertSafeUserQuery('relata', ['SELECT id, name FROM dbo.projects'])
  );
  assert.doesNotThrow(() =>
    assertSafeUserQuery('test', ['CREATE TABLE dbo.Demo (id INT PRIMARY KEY)'])
  );
});

test('mapSqlServerTypeToRelata maps UTF-16 byte lengths and T-SQL types accurately', () => {
  assert.deepEqual(
    mapSqlServerTypeToRelata({ data_type: 'nvarchar', max_length: 200 }),
    { type: 'VARCHAR', typeParam: '100' }
  );
  assert.deepEqual(
    mapSqlServerTypeToRelata({ data_type: 'nvarchar', max_length: -1 }),
    { type: 'TEXT', typeParam: '' }
  );
  assert.deepEqual(mapSqlServerTypeToRelata({ data_type: 'bit' }), {
    type: 'BOOLEAN',
    typeParam: '',
  });
  assert.deepEqual(mapSqlServerTypeToRelata({ data_type: 'uniqueidentifier' }), {
    type: 'UUID',
    typeParam: '',
  });
  assert.equal(cleanDefaultDefinition('((0))'), '0');
});

test('mapRelataColumnTypeToTsql caps NVARCHAR above 4000 to MAX', () => {
  assert.equal(mapRelataColumnTypeToTsql({ type: 'VARCHAR', typeParam: '120' }), 'NVARCHAR(120)');
  assert.equal(mapRelataColumnTypeToTsql({ type: 'VARCHAR', typeParam: '5000' }), 'NVARCHAR(MAX)');
  assert.equal(
    mapRelataColumnTypeToTsql({ type: 'DECIMAL', typeParam: '12,4' }),
    'DECIMAL(12,4)'
  );
  assert.equal(mapRelataColumnTypeToTsql({ type: 'BOOLEAN' }), 'BIT');
});

test('sanitizeTsqlDefault accepts safe defaults and rejects SQL injection attempts', () => {
  assert.equal(sanitizeTsqlDefault({ name: 'created_at', defaultValue: 'now()' }), 'SYSUTCDATETIME()');
  assert.equal(sanitizeTsqlDefault({ name: 'active', defaultValue: 'true' }), '1');
  assert.throws(
    () => sanitizeTsqlDefault({ name: 'x', defaultValue: '1; DROP TABLE users' }),
    { statusCode: 400 }
  );
});

test('parseValueForSqlType validates numbers, booleans, and dates cleanly', () => {
  assert.equal(parseValueForSqlType('42', 'int'), 42);
  assert.equal(parseValueForSqlType('12,5', 'decimal'), 12.5);
  assert.equal(parseValueForSqlType('1', 'bit'), true);
  assert.ok(parseValueForSqlType('2026-12-23T10:00:00.000Z', 'datetime2') instanceof Date);
  assert.throws(() => parseValueForSqlType('abc', 'int'));
});

test('splitSchemaAndTable & sortTablesByFkDependencies handle schema prefixes and FK parents first', () => {
  assert.deepEqual(splitSchemaAndTable({ name: 'sales.Orders' }), {
    schemaName: 'sales',
    tableName: 'Orders',
  });
  assert.deepEqual(splitSchemaAndTable({ name: 'Musteriler' }), {
    schemaName: 'dbo',
    tableName: 'Musteriler',
  });

  const sorted = sortTablesByFkDependencies(
    [
      { id: 'orders', name: 'Orders' },
      { id: 'customers', name: 'Customers' },
    ],
    [{ sourceTableId: 'orders', targetTableId: 'customers', cardinality: '1:N' }]
  );
  assert.deepEqual(
    sorted.map((t) => t.id),
    ['customers', 'orders']
  );
});

test('serializeQueryRecordset preserves column metadata for empty recordsets and truncates rows', () => {
  const emptyRs = Object.assign([], { columns: { id: {}, ad: {} } });
  assert.deepEqual(serializeQueryRecordset(emptyRs, 200), {
    columns: ['id', 'ad'],
    rows: [],
    totalRows: 0,
    truncated: false,
  });

  const oversized = Array.from({ length: 5 }, (_, i) => ({ id: i + 1 }));
  assert.deepEqual(serializeQueryRecordset(oversized, 3), {
    columns: ['id'],
    rows: [{ id: 1 }, { id: 2 }, { id: 3 }],
    totalRows: 5,
    truncated: true,
  });
});
