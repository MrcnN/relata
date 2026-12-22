import { describe, expect, it } from 'vitest';
import { validateSchema } from '../schemaValidator.js';

function col(id, name, type = 'UUID', extra = {}) {
  return {
    id,
    name,
    type,
    typeParam: '',
    isPk: false,
    isFk: false,
    isUnique: false,
    isNotNull: false,
    isIndexed: false,
    isAutoIncrement: false,
    defaultValue: '',
    ...extra,
  };
}

function table(id, name, columns) {
  return { id, name, accent: 'navy', position: { x: 0, y: 0 }, columns };
}

describe('schemaValidator', () => {
  it('tekrar eden kolon, boş tablo adı ve kopuk FK referansını danger olarak raporlar', () => {
    const t1 = table('t1', 'users', [
      col('c1', 'id', 'UUID', { isPk: true }),
      col('c2', 'email', 'VARCHAR', { typeParam: '255' }),
      col('c3', 'EMAIL', 'VARCHAR', { typeParam: '255' }),
    ]);
    const t2 = table('t2', '   ', [col('c4', 'id', 'INT', { isPk: true })]);
    const brokenRel = {
      id: 'r-broken',
      sourceTableId: 't1',
      sourceColumnId: 'c1',
      targetTableId: 'missing-table',
      targetColumnId: 'missing-col',
      cardinality: '1:N',
    };

    const result = validateSchema([t1, t2], [brokenRel]);
    expect(result.hasBlockingErrors).toBe(true);
    expect(result.summary.danger).toBeGreaterThanOrEqual(3);
    expect(result.diagnostics.some((d) => d.title === 'Tekrar Eden Kolon Adı' && d.level === 'danger')).toBe(true);
    expect(result.diagnostics.some((d) => d.title === 'Boş Tablo Adı' && d.level === 'danger')).toBe(true);
    expect(result.diagnostics.some((d) => d.title === 'Kopuk FK Referansı' && d.level === 'danger')).toBe(true);
  });

  it('PK olmayan tablo ve FK veri tipi uyuşmazlığı için warning üretir', () => {
    const users = table('t-u', 'users', [col('u-id', 'id', 'UUID', { isPk: true })]);
    const logs = table('t-l', 'audit_logs', [col('l-uid', 'user_id', 'INT', { isFk: true })]);
    const rel = {
      id: 'r1',
      sourceTableId: 't-l',
      sourceColumnId: 'l-uid',
      targetTableId: 't-u',
      targetColumnId: 'u-id',
      cardinality: '1:N',
    };

    const result = validateSchema([users, logs], [rel]);
    expect(result.hasBlockingErrors).toBe(false);
    expect(result.diagnostics.some((d) => d.title === 'Primary Key Eksik' && d.level === 'warning')).toBe(true);
    expect(result.diagnostics.some((d) => d.title === 'FK Veri Tipi Uyuşmazlığı' && d.level === 'warning')).toBe(true);
  });

  it('indekssiz FK ve created_at eksikliği için tip; genel özet için info üretir', () => {
    const users = table('t-u', 'users', [
      col('u-id', 'id', 'UUID', { isPk: true }),
      col('u-ca', 'created_at', 'TIMESTAMP'),
    ]);
    const orders = table('t-o', 'orders', [
      col('o-id', 'id', 'UUID', { isPk: true }),
      col('o-uid', 'user_id', 'UUID', { isFk: true, isIndexed: false }),
    ]);
    const rel = {
      id: 'r1',
      sourceTableId: 't-o',
      sourceColumnId: 'o-uid',
      targetTableId: 't-u',
      targetColumnId: 'u-id',
      cardinality: '1:N',
    };

    const result = validateSchema([users, orders], [rel]);
    expect(result.diagnostics.some((d) => d.title === 'FK İndeks Önerisi' && d.level === 'tip')).toBe(true);
    expect(
      result.diagnostics.some(
        (d) => d.title === 'Zaman Damgası Önerisi' && d.tableId === 't-o' && d.level === 'tip'
      )
    ).toBe(true);
    expect(result.diagnostics.some((d) => d.level === 'info')).toBe(true);
  });
});
