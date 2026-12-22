import 'dotenv/config';
import crypto from 'node:crypto';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import bcrypt from 'bcryptjs';
import { closePool, sql, withTransaction } from './pool.js';

export const DEMO_USER_EMAIL = 'demo@relata.dev';
export const DEMO_USER_NAME = 'Demo Kullanıcı';

function col(name, type = 'UUID', extra = {}) {
  return {
    id: crypto.randomUUID(),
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

function buildEcommerceSchema() {
  const usersId = col('id', 'UUID', { isPk: true, isNotNull: true });
  const users = {
    id: crypto.randomUUID(),
    name: 'users',
    accent: 'navy',
    position: { x: 80, y: 100 },
    columns: [
      usersId,
      col('email', 'VARCHAR', { typeParam: '255', isUnique: true, isNotNull: true }),
      col('full_name', 'VARCHAR', { typeParam: '120', isNotNull: true }),
      col('created_at', 'TIMESTAMP', { isNotNull: true, defaultValue: 'NOW()' }),
    ],
  };

  const ordersId = col('id', 'UUID', { isPk: true, isNotNull: true });
  const ordersUserId = col('user_id', 'UUID', { isFk: true, isNotNull: true, isIndexed: true });
  const orders = {
    id: crypto.randomUUID(),
    name: 'orders',
    accent: 'blue',
    position: { x: 450, y: 80 },
    columns: [
      ordersId,
      ordersUserId,
      col('total_amount', 'DECIMAL', { typeParam: '10,2', isNotNull: true, defaultValue: '0.00' }),
      col('status', 'VARCHAR', { typeParam: '32', isNotNull: true, defaultValue: "'pending'" }),
      col('created_at', 'TIMESTAMP', { isNotNull: true, defaultValue: 'NOW()' }),
    ],
  };

  const productsId = col('id', 'UUID', { isPk: true, isNotNull: true });
  const products = {
    id: crypto.randomUUID(),
    name: 'products',
    accent: 'green',
    position: { x: 80, y: 360 },
    columns: [
      productsId,
      col('sku', 'VARCHAR', { typeParam: '64', isUnique: true, isNotNull: true }),
      col('title', 'VARCHAR', { typeParam: '180', isNotNull: true }),
      col('price', 'DECIMAL', { typeParam: '10,2', isNotNull: true }),
      col('stock', 'INT', { isNotNull: true, defaultValue: '0' }),
    ],
  };

  const itemOrderId = col('order_id', 'UUID', { isPk: true, isFk: true, isNotNull: true });
  const itemProductId = col('product_id', 'UUID', { isPk: true, isFk: true, isNotNull: true });
  const orderItems = {
    id: crypto.randomUUID(),
    name: 'order_items',
    accent: 'amber',
    position: { x: 450, y: 360 },
    columns: [
      itemOrderId,
      itemProductId,
      col('quantity', 'INT', { isNotNull: true, defaultValue: '1' }),
      col('unit_price', 'DECIMAL', { typeParam: '10,2', isNotNull: true }),
    ],
  };

  return {
    tables: [users, orders, products, orderItems],
    relations: [
      {
        id: crypto.randomUUID(),
        sourceTableId: orders.id,
        sourceColumnId: ordersUserId.id,
        targetTableId: users.id,
        targetColumnId: usersId.id,
        cardinality: '1:N',
        onDelete: 'CASCADE',
        onUpdate: 'CASCADE',
      },
      {
        id: crypto.randomUUID(),
        sourceTableId: orderItems.id,
        sourceColumnId: itemOrderId.id,
        targetTableId: orders.id,
        targetColumnId: ordersId.id,
        cardinality: '1:N',
        onDelete: 'CASCADE',
        onUpdate: 'CASCADE',
      },
      {
        id: crypto.randomUUID(),
        sourceTableId: orderItems.id,
        sourceColumnId: itemProductId.id,
        targetTableId: products.id,
        targetColumnId: productsId.id,
        cardinality: '1:N',
        onDelete: 'NO ACTION',
        onUpdate: 'NO ACTION',
      },
    ],
  };
}

function buildSaasStarterSchema() {
  const wsId = col('id', 'UUID', { isPk: true, isNotNull: true });
  const workspaces = {
    id: crypto.randomUUID(),
    name: 'workspaces',
    accent: 'navy',
    position: { x: 100, y: 120 },
    columns: [
      wsId,
      col('slug', 'VARCHAR', { typeParam: '80', isUnique: true, isNotNull: true }),
      col('name', 'VARCHAR', { typeParam: '120', isNotNull: true }),
      col('plan', 'VARCHAR', { typeParam: '32', isNotNull: true, defaultValue: "'free'" }),
      col('created_at', 'TIMESTAMP', { isNotNull: true, defaultValue: 'NOW()' }),
    ],
  };

  const apiKeyWsId = col('workspace_id', 'UUID', { isFk: true, isNotNull: true, isIndexed: true });
  const apiKeys = {
    id: crypto.randomUUID(),
    name: 'api_keys',
    accent: 'blue',
    position: { x: 470, y: 120 },
    columns: [
      col('id', 'UUID', { isPk: true, isNotNull: true }),
      apiKeyWsId,
      col('label', 'VARCHAR', { typeParam: '100', isNotNull: true }),
      col('key_hash', 'TEXT', { isUnique: true, isNotNull: true }),
      col('is_active', 'BOOLEAN', { isNotNull: true, defaultValue: 'TRUE' }),
      col('created_at', 'TIMESTAMP', { isNotNull: true, defaultValue: 'NOW()' }),
    ],
  };

  return {
    tables: [workspaces, apiKeys],
    relations: [
      {
        id: crypto.randomUUID(),
        sourceTableId: apiKeys.id,
        sourceColumnId: apiKeyWsId.id,
        targetTableId: workspaces.id,
        targetColumnId: wsId.id,
        cardinality: '1:N',
        onDelete: 'CASCADE',
        onUpdate: 'CASCADE',
      },
    ],
  };
}

/**
 * Gerçek SQL Server veritabanına Demo kullanıcısını ve başlangıç projelerini ekler (idempotent).
 */
export async function seedDemoData() {
  const passwordHash = await bcrypt.hash('Demo1234!', 10);

  return withTransaction(async (runTx) => {
    const foundUser = await runTx(
      `SELECT id, email, name, is_demo, created_at
       FROM dbo.users
       WHERE email = @email`,
      [['email', sql.NVarChar(255), DEMO_USER_EMAIL]]
    );

    let demoUser = foundUser.recordset[0];
    if (!demoUser) {
      const insertedUser = await runTx(
        `INSERT INTO dbo.users (email, name, password_hash, is_demo)
         OUTPUT INSERTED.id, INSERTED.email, INSERTED.name, INSERTED.is_demo, INSERTED.created_at
         VALUES (@email, @name, @passwordHash, 1)`,
        [
          ['email', sql.NVarChar(255), DEMO_USER_EMAIL],
          ['name', sql.NVarChar(120), DEMO_USER_NAME],
          ['passwordHash', sql.NVarChar(255), passwordHash],
        ]
      );
      demoUser = insertedUser.recordset[0];
    }

    const existingProjects = await runTx(
      'SELECT COUNT(*) AS count FROM dbo.projects WHERE user_id = @userId',
      [['userId', sql.UniqueIdentifier, demoUser.id]]
    );

    if (existingProjects.recordset[0].count === 0) {
      const ecommerceSchema = buildEcommerceSchema();
      const saasSchema = buildSaasStarterSchema();

      const insertedFirst = await runTx(
        `INSERT INTO dbo.projects (user_id, name, description, dialect, schema_json)
         OUTPUT INSERTED.id
         VALUES (@userId, @name, @description, @dialect, @schemaJson)`,
        [
          ['userId', sql.UniqueIdentifier, demoUser.id],
          ['name', sql.NVarChar(160), 'E-Ticaret Çekirdek Şeması'],
          [
            'description',
            sql.NVarChar(sql.MAX),
            'Kullanıcılar, siparişler, ürünler ve sipariş kalemlerinden oluşan ilişkisel model.',
          ],
          ['dialect', sql.NVarChar(20), 'tsql'],
          ['schemaJson', sql.NVarChar(sql.MAX), JSON.stringify(ecommerceSchema)],
        ]
      );

      await runTx(
        `INSERT INTO dbo.projects (user_id, name, description, dialect, schema_json)
         VALUES (@userId, @name, @description, @dialect, @schemaJson)`,
        [
          ['userId', sql.UniqueIdentifier, demoUser.id],
          ['name', sql.NVarChar(160), 'SaaS Çalışma Alanı'],
          [
            'description',
            sql.NVarChar(sql.MAX),
            'Çok kiracılı çalışma alanı ve API anahtarları başlangıç şeması.',
          ],
          ['dialect', sql.NVarChar(20), 'tsql'],
          ['schemaJson', sql.NVarChar(sql.MAX), JSON.stringify(saasSchema)],
        ]
      );

      await runTx(
        `INSERT INTO dbo.project_snapshots (project_id, created_by, label, dialect, schema_json)
         VALUES (@projectId, @createdBy, @label, @dialect, @schemaJson)`,
        [
          ['projectId', sql.UniqueIdentifier, insertedFirst.recordset[0].id],
          ['createdBy', sql.UniqueIdentifier, demoUser.id],
          ['label', sql.NVarChar(160), 'İlk Veritabanı Kurulumu'],
          ['dialect', sql.NVarChar(20), 'tsql'],
          ['schemaJson', sql.NVarChar(sql.MAX), JSON.stringify(ecommerceSchema)],
        ]
      );
    }

    return demoUser;
  });
}

const isDirectExecution =
  process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);

if (isDirectExecution) {
  await import('dotenv/config');
  seedDemoData()
    .then(async (user) => {
      console.log(`Demo verisi SQL Server'a eklendi: ${user.email}`);
      await closePool();
    })
    .catch(async (error) => {
      console.error('Seed hatası:', error);
      await closePool();
      process.exit(1);
    });
}
