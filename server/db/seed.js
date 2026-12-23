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

function rel(sourceTableId, sourceColumnId, targetTableId, targetColumnId, cardinality = '1:N', onDelete = 'CASCADE') {
  return {
    id: crypto.randomUUID(),
    sourceTableId,
    sourceColumnId,
    targetTableId,
    targetColumnId,
    cardinality,
    onDelete,
    onUpdate: 'NO ACTION',
  };
}

function buildEcommerceTemplateSchema() {
  const usersId = col('id', 'UUID', { isPk: true, isNotNull: true });
  const users = {
    id: crypto.randomUUID(),
    name: 'users',
    accent: 'navy',
    position: { x: 60, y: 80 },
    columns: [
      usersId,
      col('email', 'VARCHAR', { typeParam: '255', isUnique: true, isNotNull: true }),
      col('full_name', 'VARCHAR', { typeParam: '120', isNotNull: true }),
      col('created_at', 'TIMESTAMP', { isNotNull: true, defaultValue: 'NOW()' }),
    ],
  };

  const catId = col('id', 'INT', { isPk: true, isAutoIncrement: true, isNotNull: true });
  const categories = {
    id: crypto.randomUUID(),
    name: 'categories',
    accent: 'slate',
    position: { x: 60, y: 340 },
    columns: [
      catId,
      col('slug', 'VARCHAR', { typeParam: '100', isUnique: true, isNotNull: true }),
      col('name', 'VARCHAR', { typeParam: '120', isNotNull: true }),
    ],
  };

  const productsId = col('id', 'UUID', { isPk: true, isNotNull: true });
  const productsCatId = col('category_id', 'INT', { isFk: true, isNotNull: true, isIndexed: true });
  const products = {
    id: crypto.randomUUID(),
    name: 'products',
    accent: 'green',
    position: { x: 430, y: 340 },
    columns: [
      productsId,
      productsCatId,
      col('sku', 'VARCHAR', { typeParam: '64', isUnique: true, isNotNull: true }),
      col('title', 'VARCHAR', { typeParam: '180', isNotNull: true }),
      col('price', 'DECIMAL', { typeParam: '10,2', isNotNull: true }),
      col('stock', 'INT', { isNotNull: true, defaultValue: '0' }),
    ],
  };

  const ordersId = col('id', 'UUID', { isPk: true, isNotNull: true });
  const ordersUserId = col('user_id', 'UUID', { isFk: true, isNotNull: true, isIndexed: true });
  const orders = {
    id: crypto.randomUUID(),
    name: 'orders',
    accent: 'blue',
    position: { x: 430, y: 60 },
    columns: [
      ordersId,
      ordersUserId,
      col('total_amount', 'DECIMAL', { typeParam: '10,2', isNotNull: true, defaultValue: '0.00' }),
      col('status', 'VARCHAR', { typeParam: '32', isNotNull: true, defaultValue: "'pending'" }),
      col('created_at', 'TIMESTAMP', { isNotNull: true, defaultValue: 'NOW()' }),
    ],
  };

  const itemOrderId = col('order_id', 'UUID', { isPk: true, isFk: true, isNotNull: true });
  const itemProductId = col('product_id', 'UUID', { isPk: true, isFk: true, isNotNull: true });
  const orderItems = {
    id: crypto.randomUUID(),
    name: 'order_items',
    accent: 'amber',
    position: { x: 800, y: 200 },
    columns: [
      itemOrderId,
      itemProductId,
      col('quantity', 'INT', { isNotNull: true, defaultValue: '1' }),
      col('unit_price', 'DECIMAL', { typeParam: '10,2', isNotNull: true }),
    ],
  };

  return {
    tables: [users, categories, products, orders, orderItems],
    relations: [
      rel(orders.id, ordersUserId.id, users.id, usersId.id, '1:N', 'CASCADE'),
      rel(products.id, productsCatId.id, categories.id, catId.id, '1:N', 'NO ACTION'),
      rel(orderItems.id, itemOrderId.id, orders.id, ordersId.id, '1:N', 'CASCADE'),
      rel(orderItems.id, itemProductId.id, products.id, productsId.id, '1:N', 'NO ACTION'),
    ],
  };
}

function buildSaasMultiTenantTemplateSchema() {
  const tenantId = col('id', 'UUID', { isPk: true, isNotNull: true });
  const tenants = {
    id: crypto.randomUUID(),
    name: 'tenants',
    accent: 'navy',
    position: { x: 70, y: 120 },
    columns: [
      tenantId,
      col('slug', 'VARCHAR', { typeParam: '80', isUnique: true, isNotNull: true }),
      col('name', 'VARCHAR', { typeParam: '140', isNotNull: true }),
      col('plan', 'VARCHAR', { typeParam: '32', isNotNull: true, defaultValue: "'starter'" }),
      col('created_at', 'TIMESTAMP', { isNotNull: true, defaultValue: 'NOW()' }),
    ],
  };

  const userId = col('id', 'UUID', { isPk: true, isNotNull: true });
  const users = {
    id: crypto.randomUUID(),
    name: 'users',
    accent: 'slate',
    position: { x: 70, y: 380 },
    columns: [
      userId,
      col('email', 'VARCHAR', { typeParam: '255', isUnique: true, isNotNull: true }),
      col('name', 'VARCHAR', { typeParam: '120', isNotNull: true }),
      col('created_at', 'TIMESTAMP', { isNotNull: true, defaultValue: 'NOW()' }),
    ],
  };

  const memTenantId = col('tenant_id', 'UUID', { isPk: true, isFk: true, isNotNull: true });
  const memUserId = col('user_id', 'UUID', { isPk: true, isFk: true, isNotNull: true });
  const memberships = {
    id: crypto.randomUUID(),
    name: 'memberships',
    accent: 'green',
    position: { x: 450, y: 320 },
    columns: [
      memTenantId,
      memUserId,
      col('role', 'VARCHAR', { typeParam: '32', isNotNull: true, defaultValue: "'member'" }),
      col('created_at', 'TIMESTAMP', { isNotNull: true, defaultValue: 'NOW()' }),
    ],
  };

  const subTenantId = col('tenant_id', 'UUID', { isFk: true, isUnique: true, isNotNull: true });
  const subscriptions = {
    id: crypto.randomUUID(),
    name: 'subscriptions',
    accent: 'amber',
    position: { x: 450, y: 70 },
    columns: [
      col('id', 'UUID', { isPk: true, isNotNull: true }),
      subTenantId,
      col('status', 'VARCHAR', { typeParam: '32', isNotNull: true, defaultValue: "'active'" }),
      col('renews_at', 'TIMESTAMP', { isNotNull: true }),
    ],
  };

  const keyTenantId = col('tenant_id', 'UUID', { isFk: true, isNotNull: true, isIndexed: true });
  const apiKeys = {
    id: crypto.randomUUID(),
    name: 'api_keys',
    accent: 'blue',
    position: { x: 820, y: 120 },
    columns: [
      col('id', 'UUID', { isPk: true, isNotNull: true }),
      keyTenantId,
      col('label', 'VARCHAR', { typeParam: '100', isNotNull: true }),
      col('key_hash', 'TEXT', { isUnique: true, isNotNull: true }),
      col('is_active', 'BOOLEAN', { isNotNull: true, defaultValue: 'TRUE' }),
      col('created_at', 'TIMESTAMP', { isNotNull: true, defaultValue: 'NOW()' }),
    ],
  };

  return {
    tables: [tenants, users, memberships, subscriptions, apiKeys],
    relations: [
      rel(memberships.id, memTenantId.id, tenants.id, tenantId.id, '1:N', 'CASCADE'),
      rel(memberships.id, memUserId.id, users.id, userId.id, '1:N', 'CASCADE'),
      rel(subscriptions.id, subTenantId.id, tenants.id, tenantId.id, '1:1', 'CASCADE'),
      rel(apiKeys.id, keyTenantId.id, tenants.id, tenantId.id, '1:N', 'CASCADE'),
    ],
  };
}

function buildBlogCmsTemplateSchema() {
  const authorId = col('id', 'UUID', { isPk: true, isNotNull: true });
  const authors = {
    id: crypto.randomUUID(),
    name: 'authors',
    accent: 'navy',
    position: { x: 60, y: 90 },
    columns: [
      authorId,
      col('username', 'VARCHAR', { typeParam: '60', isUnique: true, isNotNull: true }),
      col('display_name', 'VARCHAR', { typeParam: '120', isNotNull: true }),
      col('bio', 'TEXT'),
    ],
  };

  const catId = col('id', 'INT', { isPk: true, isAutoIncrement: true, isNotNull: true });
  const categories = {
    id: crypto.randomUUID(),
    name: 'categories',
    accent: 'slate',
    position: { x: 60, y: 340 },
    columns: [
      catId,
      col('slug', 'VARCHAR', { typeParam: '80', isUnique: true, isNotNull: true }),
      col('title', 'VARCHAR', { typeParam: '100', isNotNull: true }),
    ],
  };

  const postId = col('id', 'UUID', { isPk: true, isNotNull: true });
  const postAuthorId = col('author_id', 'UUID', { isFk: true, isNotNull: true, isIndexed: true });
  const postCatId = col('category_id', 'INT', { isFk: true, isIndexed: true });
  const posts = {
    id: crypto.randomUUID(),
    name: 'posts',
    accent: 'blue',
    position: { x: 430, y: 120 },
    columns: [
      postId,
      postAuthorId,
      postCatId,
      col('slug', 'VARCHAR', { typeParam: '180', isUnique: true, isNotNull: true }),
      col('title', 'VARCHAR', { typeParam: '220', isNotNull: true }),
      col('body', 'TEXT', { isNotNull: true }),
      col('is_published', 'BOOLEAN', { isNotNull: true, defaultValue: 'FALSE' }),
      col('created_at', 'TIMESTAMP', { isNotNull: true, defaultValue: 'NOW()' }),
    ],
  };

  const tagId = col('id', 'INT', { isPk: true, isAutoIncrement: true, isNotNull: true });
  const tags = {
    id: crypto.randomUUID(),
    name: 'tags',
    accent: 'amber',
    position: { x: 820, y: 360 },
    columns: [
      tagId,
      col('name', 'VARCHAR', { typeParam: '60', isUnique: true, isNotNull: true }),
    ],
  };

  const ptPostId = col('post_id', 'UUID', { isPk: true, isFk: true, isNotNull: true });
  const ptTagId = col('tag_id', 'INT', { isPk: true, isFk: true, isNotNull: true });
  const postTags = {
    id: crypto.randomUUID(),
    name: 'post_tags',
    accent: 'green',
    position: { x: 430, y: 400 },
    columns: [ptPostId, ptTagId],
  };

  const commentPostId = col('post_id', 'UUID', { isFk: true, isNotNull: true, isIndexed: true });
  const comments = {
    id: crypto.randomUUID(),
    name: 'comments',
    accent: 'slate',
    position: { x: 820, y: 90 },
    columns: [
      col('id', 'UUID', { isPk: true, isNotNull: true }),
      commentPostId,
      col('author_name', 'VARCHAR', { typeParam: '100', isNotNull: true }),
      col('content', 'TEXT', { isNotNull: true }),
      col('created_at', 'TIMESTAMP', { isNotNull: true, defaultValue: 'NOW()' }),
    ],
  };

  return {
    tables: [authors, categories, posts, tags, postTags, comments],
    relations: [
      rel(posts.id, postAuthorId.id, authors.id, authorId.id, '1:N', 'CASCADE'),
      rel(posts.id, postCatId.id, categories.id, catId.id, '1:N', 'SET NULL'),
      rel(postTags.id, ptPostId.id, posts.id, postId.id, '1:N', 'CASCADE'),
      rel(postTags.id, ptTagId.id, tags.id, tagId.id, '1:N', 'CASCADE'),
      rel(comments.id, commentPostId.id, posts.id, postId.id, '1:N', 'CASCADE'),
    ],
  };
}

function getTemplateDefinitions() {
  return [
    {
      slug: 'ecommerce',
      name: 'E-Ticaret Çekirdek Şeması',
      category: 'Ticaret',
      description: 'Kullanıcılar, kategoriler, ürünler, siparişler ve sipariş kalemlerinden oluşan ilişkisel model.',
      dialect: 'tsql',
      sortOrder: 1,
      schema: buildEcommerceTemplateSchema(),
    },
    {
      slug: 'saas-multi-tenant',
      name: 'SaaS Multi-Tenant',
      category: 'SaaS',
      description: 'Kiracılar, kullanıcı üyelikleri, 1:1 abonelikler ve API anahtarları mimarisi.',
      dialect: 'tsql',
      sortOrder: 2,
      schema: buildSaasMultiTenantTemplateSchema(),
    },
    {
      slug: 'blog-cms',
      name: 'Blog / CMS',
      category: 'İçerik',
      description: 'Yazarlar, yazılar, kategoriler, N:M etiket ara tablosu ve yorumlar şeması.',
      dialect: 'tsql',
      sortOrder: 3,
      schema: buildBlogCmsTemplateSchema(),
    },
  ];
}

/**
 * 3 hazır şema şablonunu ve Demo kullanıcısını gerçek SQL Server veritabanına ekler (idempotent).
 */
export async function seedDemoData() {
  const passwordHash = await bcrypt.hash('Demo1234!', 10);
  const templates = getTemplateDefinitions();

  return withTransaction(async (runTx) => {
    for (const tpl of templates) {
      const existingTpl = await runTx(
        'SELECT id FROM dbo.schema_templates WHERE slug = @slug',
        [['slug', sql.NVarChar(64), tpl.slug]]
      );

      if (existingTpl.recordset.length === 0) {
        await runTx(
          `INSERT INTO dbo.schema_templates (slug, name, category, description, dialect, schema_json, sort_order)
           VALUES (@slug, @name, @category, @description, @dialect, @schemaJson, @sortOrder)`,
          [
            ['slug', sql.NVarChar(64), tpl.slug],
            ['name', sql.NVarChar(120), tpl.name],
            ['category', sql.NVarChar(60), tpl.category],
            ['description', sql.NVarChar(sql.MAX), tpl.description],
            ['dialect', sql.NVarChar(20), tpl.dialect],
            ['schemaJson', sql.NVarChar(sql.MAX), JSON.stringify(tpl.schema)],
            ['sortOrder', sql.Int, tpl.sortOrder],
          ]
        );
      }
    }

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
      const ecommerce = templates[0];
      const saas = templates[1];

      const insertedFirst = await runTx(
        `INSERT INTO dbo.projects (user_id, name, description, dialect, schema_json)
         OUTPUT INSERTED.id
         VALUES (@userId, @name, @description, @dialect, @schemaJson)`,
        [
          ['userId', sql.UniqueIdentifier, demoUser.id],
          ['name', sql.NVarChar(160), ecommerce.name],
          ['description', sql.NVarChar(sql.MAX), ecommerce.description],
          ['dialect', sql.NVarChar(20), ecommerce.dialect],
          ['schemaJson', sql.NVarChar(sql.MAX), JSON.stringify(ecommerce.schema)],
        ]
      );

      await runTx(
        `INSERT INTO dbo.projects (user_id, name, description, dialect, schema_json)
         VALUES (@userId, @name, @description, @dialect, @schemaJson)`,
        [
          ['userId', sql.UniqueIdentifier, demoUser.id],
          ['name', sql.NVarChar(160), saas.name],
          ['description', sql.NVarChar(sql.MAX), saas.description],
          ['dialect', sql.NVarChar(20), saas.dialect],
          ['schemaJson', sql.NVarChar(sql.MAX), JSON.stringify(saas.schema)],
        ]
      );

      await runTx(
        `INSERT INTO dbo.project_snapshots (project_id, created_by, label, dialect, schema_json)
         VALUES (@projectId, @createdBy, @label, @dialect, @schemaJson)`,
        [
          ['projectId', sql.UniqueIdentifier, insertedFirst.recordset[0].id],
          ['createdBy', sql.UniqueIdentifier, demoUser.id],
          ['label', sql.NVarChar(160), 'İlk Veritabanı Kurulumu'],
          ['dialect', sql.NVarChar(20), ecommerce.dialect],
          ['schemaJson', sql.NVarChar(sql.MAX), JSON.stringify(ecommerce.schema)],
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
      console.log(`Demo ve şablon verisi SQL Server'a eklendi: ${user.email}`);
      await closePool();
    })
    .catch(async (error) => {
      console.error('Seed hatası:', error);
      await closePool();
      process.exit(1);
    });
}
