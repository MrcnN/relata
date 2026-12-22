import { describe, expect, it } from 'vitest';
import { createInitialSchema } from '../../store/schemaConstants.js';
import { generateSql } from '../sqlGenerator.js';
import { parseSqlToSchema } from '../sqlParser.js';

describe('sqlParser', () => {
  it('PostgreSQL CREATE TABLE, CONSTRAINT FOREIGN KEY ve CREATE INDEX ifadelerini ayrıştırır', () => {
    const sql = `
      -- Kullanıcılar tablosu
      CREATE TABLE "users" (
        "id" UUID PRIMARY KEY,
        "email" VARCHAR(255) NOT NULL UNIQUE,
        "created_at" TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );

      CREATE TABLE "orders" (
        "id" SERIAL PRIMARY KEY,
        "user_id" UUID NOT NULL,
        "total" DECIMAL(10,2) DEFAULT 0.00,
        CONSTRAINT "fk_orders_user" FOREIGN KEY ("user_id") REFERENCES "users" ("id") ON DELETE CASCADE ON UPDATE CASCADE
      );

      CREATE INDEX "idx_orders_user_id" ON "orders" ("user_id");
    `;

    const { tables, relations } = parseSqlToSchema(sql);
    expect(tables).toHaveLength(2);
    expect(relations).toHaveLength(1);

    const users = tables.find((t) => t.name === 'users');
    const orders = tables.find((t) => t.name === 'orders');
    expect(users.columns.find((c) => c.name === 'email')).toMatchObject({
      type: 'VARCHAR',
      typeParam: '255',
      isUnique: true,
      isNotNull: true,
    });

    const ordersId = orders.columns.find((c) => c.name === 'id');
    expect(ordersId).toMatchObject({
      type: 'INT',
      isPk: true,
      isAutoIncrement: true,
    });

    const ordersUid = orders.columns.find((c) => c.name === 'user_id');
    expect(ordersUid.isFk).toBe(true);
    expect(ordersUid.isIndexed).toBe(true);

    expect(relations[0]).toMatchObject({
      sourceTableId: orders.id,
      sourceColumnId: ordersUid.id,
      targetTableId: users.id,
      cardinality: '1:N',
      onDelete: 'CASCADE',
      onUpdate: 'CASCADE',
    });
  });

  it('MySQL backtick, CHAR(36), DATETIME, JSON ve ALTER TABLE FK ifadelerini ayrıştırır', () => {
    const sql = `
      CREATE TABLE \`accounts\` (
        \`id\` CHAR(36) NOT NULL,
        \`meta\` JSON,
        \`created_at\` DATETIME DEFAULT CURRENT_TIMESTAMP,
        PRIMARY KEY (\`id\`)
      );

      CREATE TABLE \`sessions\` (
        \`id\` INT NOT NULL AUTO_INCREMENT PRIMARY KEY,
        \`account_id\` CHAR(36) NOT NULL UNIQUE
      );

      ALTER TABLE \`sessions\`
        ADD CONSTRAINT \`fk_sessions_account\`
        FOREIGN KEY (\`account_id\`) REFERENCES \`accounts\` (\`id\`) ON DELETE CASCADE;
    `;

    const { tables, relations } = parseSqlToSchema(sql);
    expect(tables).toHaveLength(2);
    expect(relations).toHaveLength(1);
    expect(relations[0].cardinality).toBe('1:1');

    const accounts = tables.find((t) => t.name === 'accounts');
    expect(accounts.columns.find((c) => c.name === 'id')).toMatchObject({
      type: 'UUID',
      isPk: true,
    });
    expect(accounts.columns.find((c) => c.name === 'meta').type).toBe('JSONB');
    expect(accounts.columns.find((c) => c.name === 'created_at').type).toBe('TIMESTAMP');
  });

  it('geçersiz veya boş SQL girildiğinde anlaşılır Türkçe hata fırlatır', () => {
    expect(() => parseSqlToSchema('')).toThrow('SQL metni boş olamaz.');
    expect(() => parseSqlToSchema('SELECT * FROM users;')).toThrow(
      'Geçerli bir CREATE TABLE ifadesi bulunamadı.'
    );
  });

  it('generateSql çıktısını PostgreSQL, MySQL ve T-SQL için kayıpsız geri ayrıştırır (round-trip)', () => {
    const starter = createInitialSchema();
    for (const dialect of ['postgres', 'mysql', 'tsql']) {
      const sql = generateSql(starter.tables, starter.relations, dialect);
      const parsed = parseSqlToSchema(sql);
      expect(parsed.tables).toHaveLength(2);
      expect(parsed.relations).toHaveLength(1);
    }
  });

  it('T-SQL köşeli parantez, IDENTITY(1,1), UNIQUEIDENTIFIER, BIT, DATETIME2 ve dbo şema ön ekini ayrıştırır', () => {
    const tsql = `
      CREATE TABLE [dbo].[customers] (
        [id] UNIQUEIDENTIFIER NOT NULL PRIMARY KEY,
        [code] INT IDENTITY(1,1) NOT NULL UNIQUE,
        [full_name] NVARCHAR(150) NOT NULL,
        [notes] NVARCHAR(MAX) NULL,
        [is_active] BIT NOT NULL DEFAULT 1,
        [created_at] DATETIME2 NOT NULL DEFAULT SYSUTCDATETIME()
      );
    `;

    const { tables } = parseSqlToSchema(tsql);
    expect(tables).toHaveLength(1);
    expect(tables[0].name).toBe('customers');
    expect(tables[0].columns.find((c) => c.name === 'id').type).toBe('UUID');
    expect(tables[0].columns.find((c) => c.name === 'code')).toMatchObject({
      type: 'INT',
      isAutoIncrement: true,
      isUnique: true,
    });
    expect(tables[0].columns.find((c) => c.name === 'full_name')).toMatchObject({
      type: 'VARCHAR',
      typeParam: '150',
    });
    expect(tables[0].columns.find((c) => c.name === 'notes').type).toBe('TEXT');
    expect(tables[0].columns.find((c) => c.name === 'is_active').type).toBe('BOOLEAN');
    expect(tables[0].columns.find((c) => c.name === 'created_at').type).toBe('TIMESTAMP');
  });
});
