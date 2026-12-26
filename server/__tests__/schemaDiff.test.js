import assert from 'node:assert/strict';
import test from 'node:test';
import { computeSchemaDiff } from '../utils/schemaDiff.js';

test('computeSchemaDiff detects fully synchronized table with UTF-16 nvarchar equivalence', () => {
  const diff = computeSchemaDiff({
    canvasTables: [
      {
        id: 't1',
        name: 'Musteriler',
        columns: [
          { id: 'c1', name: 'id', type: 'INT', isPk: true, isNotNull: true },
          { id: 'c2', name: 'ad', type: 'VARCHAR', typeParam: '100', isNotNull: true },
        ],
      },
    ],
    canvasRelations: [],
    dbTables: [{ object_id: 10, schema_name: 'dbo', table_name: 'Musteriler' }],
    dbColumns: [
      {
        object_id: 10,
        column_id: 1,
        column_name: 'id',
        data_type: 'int',
        max_length: 4,
        is_nullable: false,
        is_identity: true,
      },
      {
        object_id: 10,
        column_id: 2,
        column_name: 'ad',
        data_type: 'nvarchar',
        max_length: 200,
        is_nullable: false,
        is_identity: false,
      },
    ],
    dbIndexes: [{ object_id: 10, column_id: 1, is_primary_key: true }],
    dbFks: [],
  });

  assert.equal(diff.summary.isInSync, true);
  assert.equal(diff.summary.mismatchesCount, 0);
  assert.equal(diff.tables[0].status, 'in_sync');
});

test('computeSchemaDiff detects new canvas tables, db-only tables, new columns, mismatches, and missing FKs', () => {
  const diff = computeSchemaDiff({
    canvasTables: [
      {
        id: 't_orders',
        name: 'Siparisler',
        columns: [
          { id: 'o_id', name: 'id', type: 'INT', isPk: true, isNotNull: true },
          { id: 'o_cust', name: 'musteri_id', type: 'INT', isFk: true, isNotNull: true },
          { id: 'o_note', name: 'notlar', type: 'VARCHAR', typeParam: '50', isNotNull: false },
          { id: 'o_new', name: 'durum', type: 'VARCHAR', typeParam: '20', isNotNull: false },
        ],
      },
      {
        id: 't_customers',
        name: 'Musteriler',
        columns: [{ id: 'm_id', name: 'id', type: 'INT', isPk: true, isNotNull: true }],
      },
      {
        id: 't_canvas_only',
        name: 'Kategoriler',
        columns: [{ id: 'k_id', name: 'id', type: 'INT', isPk: true, isNotNull: true }],
      },
    ],
    canvasRelations: [
      {
        id: 'r1',
        sourceTableId: 't_orders',
        sourceColumnId: 'o_cust',
        targetTableId: 't_customers',
        targetColumnId: 'm_id',
        cardinality: '1:N',
      },
    ],
    dbTables: [
      { object_id: 1, schema_name: 'dbo', table_name: 'Siparisler' },
      { object_id: 2, schema_name: 'dbo', table_name: 'Musteriler' },
      { object_id: 3, schema_name: 'dbo', table_name: 'AuditLog' },
    ],
    dbColumns: [
      { object_id: 1, column_id: 1, column_name: 'id', data_type: 'int', max_length: 4, is_nullable: false },
      { object_id: 1, column_id: 2, column_name: 'musteri_id', data_type: 'int', max_length: 4, is_nullable: false },
      { object_id: 1, column_id: 3, column_name: 'notlar', data_type: 'nvarchar', max_length: 400, is_nullable: false },
      { object_id: 1, column_id: 4, column_name: 'eski_kolon', data_type: 'int', max_length: 4, is_nullable: true },
      { object_id: 2, column_id: 1, column_name: 'id', data_type: 'int', max_length: 4, is_nullable: false },
      { object_id: 3, column_id: 1, column_name: 'log_id', data_type: 'bigint', max_length: 8, is_nullable: false },
    ],
    dbIndexes: [
      { object_id: 1, column_id: 1, is_primary_key: true },
      { object_id: 2, column_id: 1, is_primary_key: true },
      { object_id: 3, column_id: 1, is_primary_key: true },
    ],
    dbFks: [],
  });

  assert.equal(diff.summary.isInSync, false);
  assert.equal(diff.summary.newTablesCount, 1);
  assert.equal(diff.summary.updatedTablesCount, 1);
  assert.equal(diff.summary.newColumnsCount, 1);
  assert.equal(diff.summary.missingFksCount, 1);
  assert.equal(diff.summary.mismatchesCount, 1);
  assert.equal(diff.summary.onlyInDbTablesCount, 1);
  assert.equal(diff.summary.onlyInDbColumnsCount, 1);

  const ordersDiff = diff.tables.find((t) => t.tableName === 'Siparisler');
  assert.equal(ordersDiff.status, 'modified');
  assert.equal(ordersDiff.addedColumnsInCanvas[0].name, 'durum');
  assert.equal(ordersDiff.columnMismatches[0].name, 'notlar');
  assert.equal(ordersDiff.missingFksInDb[0].columnName, 'musteri_id');
  assert.equal(ordersDiff.onlyInDbColumns[0].name, 'eski_kolon');
});
