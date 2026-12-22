import { describe, expect, it } from 'vitest';
import { generateSql, mapColumnType, quoteIdentifier } from '../sqlGenerator.js';

function makeTable(id, name, columns) {
  return { id, name, accent: 'navy', position: { x: 0, y: 0 }, columns };
}

function makeCol(id, name, type = 'INT', extra = {}) {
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

describe('sqlGenerator', () => {
  it('diyalekte göre identifier kaçışı yapar', () => {
    expect(quoteIdentifier('users', 'postgres')).toBe('"users"');
    expect(quoteIdentifier('user"data', 'postgres')).toBe('"user""data"');
    expect(quoteIdentifier('users', 'mysql')).toBe('`users`');
    expect(quoteIdentifier('user`data', 'mysql')).toBe('`user``data`');
  });

  it('PostgreSQL ve MySQL veri tiplerini ve AUTO_INCREMENT/SERIAL dönüşümünü doğru eşler', () => {
    expect(mapColumnType(makeCol('1', 'id', 'INT', { isAutoIncrement: true }), 'postgres')).toBe('SERIAL');
    expect(mapColumnType(makeCol('1', 'id', 'BIGINT', { isAutoIncrement: true }), 'postgres')).toBe('BIGSERIAL');
    expect(mapColumnType(makeCol('1', 'id', 'UUID'), 'postgres')).toBe('UUID');
    expect(mapColumnType(makeCol('1', 'payload', 'JSONB'), 'postgres')).toBe('JSONB');
    expect(mapColumnType(makeCol('1', 'created_at', 'TIMESTAMP'), 'postgres')).toBe('TIMESTAMPTZ');

    expect(mapColumnType(makeCol('1', 'id', 'INT', { isAutoIncrement: true }), 'mysql')).toBe('INT');
    expect(mapColumnType(makeCol('1', 'id', 'UUID'), 'mysql')).toBe('CHAR(36)');
    expect(mapColumnType(makeCol('1', 'payload', 'JSONB'), 'mysql')).toBe('JSON');
    expect(mapColumnType(makeCol('1', 'created_at', 'TIMESTAMP'), 'mysql')).toBe('DATETIME');
    expect(mapColumnType(makeCol('1', 'price', 'DECIMAL', { typeParam: '12,4' }), 'mysql')).toBe('DECIMAL(12,4)');
  });

  it('tabloları topolojik sırayla üretir (önce bağımsız tablo, sonra FK içeren tablo)', () => {
    const orders = makeTable('t-orders', 'orders', [
      makeCol('o-id', 'id', 'UUID', { isPk: true, isNotNull: true }),
      makeCol('o-uid', 'user_id', 'UUID', { isFk: true, isNotNull: true, isIndexed: true }),
    ]);
    const users = makeTable('t-users', 'users', [
      makeCol('u-id', 'id', 'UUID', { isPk: true, isNotNull: true }),
      makeCol('u-email', 'email', 'VARCHAR', { typeParam: '255', isUnique: true, isNotNull: true }),
    ]);
    const rel = {
      id: 'r1',
      sourceTableId: 't-orders',
      sourceColumnId: 'o-uid',
      targetTableId: 't-users',
      targetColumnId: 'u-id',
      cardinality: '1:N',
      onDelete: 'CASCADE',
      onUpdate: 'CASCADE',
    };

    // orders dizi içinde önce gelse bile SQL çıktısında users önce çıkmalı
    const sql = generateSql([orders, users], [rel], 'postgres');
    expect(sql.indexOf('CREATE TABLE "users"')).toBeLessThan(sql.indexOf('CREATE TABLE "orders"'));
    expect(sql).toContain('CONSTRAINT "fk_orders_user_id" FOREIGN KEY ("user_id") REFERENCES "users" ("id") ON DELETE CASCADE ON UPDATE CASCADE');
    expect(sql).toContain('CREATE INDEX "idx_orders_user_id" ON "orders" ("user_id");');
  });

  it('MySQL diyalektinde AUTO_INCREMENT, backtick ve CURRENT_TIMESTAMP üretir', () => {
    const users = makeTable('t1', 'users', [
      makeCol('c1', 'id', 'INT', { isPk: true, isAutoIncrement: true, isNotNull: true }),
      makeCol('c2', 'created_at', 'TIMESTAMP', { isNotNull: true, defaultValue: 'NOW()' }),
    ]);

    const sql = generateSql([users], [], 'mysql');
    expect(sql).toContain('CREATE TABLE `users`');
    expect(sql).toContain('`id` INT NOT NULL AUTO_INCREMENT PRIMARY KEY');
    expect(sql).toContain('`created_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP');
  });

  it('bileşik PK (composite primary key) içeren ara tabloyu doğru üretir', () => {
    const junction = makeTable('t-j', 'orders_products', [
      makeCol('c1', 'order_id', 'UUID', { isPk: true, isFk: true, isNotNull: true }),
      makeCol('c2', 'product_id', 'UUID', { isPk: true, isFk: true, isNotNull: true }),
    ]);

    const sql = generateSql([junction], [], 'postgres');
    expect(sql).toContain('CONSTRAINT "pk_orders_products" PRIMARY KEY ("order_id", "product_id")');
    expect(sql).not.toContain('"order_id" UUID NOT NULL PRIMARY KEY');
  });

  it('döngüsel veya kendine referanslı FK ilişkilerini ALTER TABLE bloğuna ayırır', () => {
    const emp = makeTable('t-emp', 'employees', [
      makeCol('e-id', 'id', 'INT', { isPk: true, isNotNull: true }),
      makeCol('e-mgr', 'manager_id', 'INT', { isFk: true }),
    ]);
    const selfRel = {
      id: 'r-self',
      sourceTableId: 't-emp',
      sourceColumnId: 'e-mgr',
      targetTableId: 't-emp',
      targetColumnId: 'e-id',
      cardinality: '1:N',
      onDelete: 'SET NULL',
      onUpdate: 'NO ACTION',
    };

    const sql = generateSql([emp], [selfRel], 'postgres');
    expect(sql).toContain('ALTER TABLE "employees" ADD CONSTRAINT "fk_employees_manager_id" FOREIGN KEY ("manager_id") REFERENCES "employees" ("id") ON DELETE SET NULL;');
  });

  it('T-SQL (SQL Server) diyalektinde IDENTITY(1,1), NVARCHAR, UNIQUEIDENTIFIER, BIT, DATETIME2 ve [tablo] kaçışı üretir', () => {
    expect(quoteIdentifier('users', 'tsql')).toBe('[users]');
    expect(quoteIdentifier('user]meta', 'tsql')).toBe('[user]]meta]');

    const users = makeTable('t-u', 'users', [
      makeCol('u-id', 'id', 'INT', { isPk: true, isAutoIncrement: true, isNotNull: true }),
      makeCol('u-guid', 'external_id', 'UUID', { isUnique: true, isNotNull: true }),
      makeCol('u-name', 'full_name', 'VARCHAR', { typeParam: '120', isNotNull: true }),
      makeCol('u-bio', 'bio', 'TEXT'),
      makeCol('u-active', 'is_active', 'BOOLEAN', { isNotNull: true, defaultValue: 'TRUE' }),
      makeCol('u-meta', 'meta', 'JSONB'),
      makeCol('u-ca', 'created_at', 'TIMESTAMP', { isNotNull: true, defaultValue: 'NOW()' }),
    ]);

    const sql = generateSql([users], [], 'tsql');
    expect(sql).toContain('CREATE TABLE [users]');
    expect(sql).toContain('[id] INT IDENTITY(1,1) NOT NULL PRIMARY KEY');
    expect(sql).toContain('[external_id] UNIQUEIDENTIFIER NOT NULL UNIQUE');
    expect(sql).toContain('[full_name] NVARCHAR(120) NOT NULL');
    expect(sql).toContain('[bio] NVARCHAR(MAX)');
    expect(sql).toContain('[is_active] BIT NOT NULL DEFAULT 1');
    expect(sql).toContain('[meta] NVARCHAR(MAX)');
    expect(sql).toContain('[created_at] DATETIME2 NOT NULL DEFAULT SYSUTCDATETIME()');
  });
});
