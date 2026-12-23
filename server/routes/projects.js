import crypto from 'node:crypto';
import { Router } from 'express';
import { query, sql } from '../db/pool.js';
import { requireAuth } from '../middleware/authMiddleware.js';

const router = Router();
const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const VALID_DIALECTS = new Set(['postgres', 'mysql', 'tsql']);

function createShareSlug(name) {
  const normalized = String(name || 'relata')
    .replace(/ğ/gi, 'g')
    .replace(/ü/gi, 'u')
    .replace(/ş/gi, 's')
    .replace(/ı/gi, 'i')
    .replace(/İ/g, 'i')
    .replace(/ö/gi, 'o')
    .replace(/ç/gi, 'c')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 24);
  const suffix = crypto.randomBytes(4).toString('hex');
  return `${normalized || 'sema'}-${suffix}`;
}

function parseSchemaJson(raw) {
  if (!raw) return { tables: [], relations: [] };
  try {
    const parsed = typeof raw === 'string' ? JSON.parse(raw) : raw;
    return {
      tables: Array.isArray(parsed?.tables) ? parsed.tables : [],
      relations: Array.isArray(parsed?.relations) ? parsed.relations : [],
    };
  } catch (error) {
    console.warn('Proje schema_json ayrıştırılamadı:', error.message);
    return { tables: [], relations: [] };
  }
}

function serializeProject(row) {
  const schema = parseSchemaJson(row.schema_json);
  return {
    id: row.id,
    userId: row.user_id,
    name: row.name,
    description: row.description || '',
    dialect: row.dialect,
    schemaJson: schema,
    tableCount: schema.tables.length,
    relationCount: schema.relations.length,
    shareSlug: row.share_slug || null,
    isPublic: Boolean(row.is_public),
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

function normalizeSchemaJson(raw) {
  if (!raw || typeof raw !== 'object') {
    return { tables: [], relations: [] };
  }
  return {
    tables: Array.isArray(raw.tables) ? raw.tables : [],
    relations: Array.isArray(raw.relations) ? raw.relations : [],
  };
}

router.use(requireAuth);

router.get('/', async (req, res, next) => {
  try {
    const search = String(req.query.q || '').trim();
    const result = await query(
      `SELECT id, user_id, name, description, dialect, schema_json, share_slug, is_public, created_at, updated_at
       FROM dbo.projects
       WHERE user_id = @userId
         AND (@search = N'' OR name LIKE N'%' + @search + N'%' OR description LIKE N'%' + @search + N'%')
       ORDER BY updated_at DESC`,
      [
        ['userId', sql.UniqueIdentifier, req.user.id],
        ['search', sql.NVarChar(160), search],
      ]
    );

    return res.json({
      ok: true,
      projects: result.recordset.map(serializeProject),
    });
  } catch (error) {
    return next(error);
  }
});

router.post('/', async (req, res, next) => {
  try {
    const name = String(req.body?.name || '').trim();
    const description = String(req.body?.description || '').trim();
    const dialect = VALID_DIALECTS.has(req.body?.dialect) ? req.body.dialect : 'tsql';
    const schemaJson = normalizeSchemaJson(req.body?.schemaJson);

    if (!name) {
      return res.status(400).json({ ok: false, message: 'Proje adı zorunludur.' });
    }

    const inserted = await query(
      `INSERT INTO dbo.projects (user_id, name, description, dialect, schema_json)
       OUTPUT INSERTED.id, INSERTED.user_id, INSERTED.name, INSERTED.description, INSERTED.dialect,
              INSERTED.schema_json, INSERTED.share_slug, INSERTED.is_public, INSERTED.created_at, INSERTED.updated_at
       VALUES (@userId, @name, @description, @dialect, @schemaJson)`,
      [
        ['userId', sql.UniqueIdentifier, req.user.id],
        ['name', sql.NVarChar(160), name],
        ['description', sql.NVarChar(sql.MAX), description],
        ['dialect', sql.NVarChar(20), dialect],
        ['schemaJson', sql.NVarChar(sql.MAX), JSON.stringify(schemaJson)],
      ]
    );

    return res.status(201).json({
      ok: true,
      project: serializeProject(inserted.recordset[0]),
    });
  } catch (error) {
    return next(error);
  }
});

router.get('/:id', async (req, res, next) => {
  try {
    const { id } = req.params;
    if (!UUID_REGEX.test(id)) {
      return res.status(400).json({ ok: false, message: 'Geçersiz proje kimliği.' });
    }

    const found = await query(
      `SELECT id, user_id, name, description, dialect, schema_json, share_slug, is_public, created_at, updated_at
       FROM dbo.projects
       WHERE id = @id AND user_id = @userId`,
      [
        ['id', sql.UniqueIdentifier, id],
        ['userId', sql.UniqueIdentifier, req.user.id],
      ]
    );

    if (found.recordset.length === 0) {
      return res.status(404).json({ ok: false, message: 'Proje bulunamadı.' });
    }

    return res.json({ ok: true, project: serializeProject(found.recordset[0]) });
  } catch (error) {
    return next(error);
  }
});

router.put('/:id', async (req, res, next) => {
  try {
    const { id } = req.params;
    if (!UUID_REGEX.test(id)) {
      return res.status(400).json({ ok: false, message: 'Geçersiz proje kimliği.' });
    }

    const existingRes = await query(
      `SELECT id, user_id, name, description, dialect, schema_json
       FROM dbo.projects
       WHERE id = @id AND user_id = @userId`,
      [
        ['id', sql.UniqueIdentifier, id],
        ['userId', sql.UniqueIdentifier, req.user.id],
      ]
    );

    if (existingRes.recordset.length === 0) {
      return res.status(404).json({ ok: false, message: 'Güncellenecek proje bulunamadı.' });
    }

    const current = existingRes.recordset[0];
    const nextName =
      req.body?.name !== undefined ? String(req.body.name).trim() : current.name;
    if (!nextName) {
      return res.status(400).json({ ok: false, message: 'Proje adı boş bırakılamaz.' });
    }

    const nextDescription =
      req.body?.description !== undefined
        ? String(req.body.description).trim()
        : current.description;
    const nextDialect =
      req.body?.dialect !== undefined && VALID_DIALECTS.has(req.body.dialect)
        ? req.body.dialect
        : current.dialect;
    const nextSchemaJsonStr =
      req.body?.schemaJson !== undefined
        ? JSON.stringify(normalizeSchemaJson(req.body.schemaJson))
        : current.schema_json;

    const updated = await query(
      `UPDATE dbo.projects
       SET name = @name,
           description = @description,
           dialect = @dialect,
           schema_json = @schemaJson,
           updated_at = SYSUTCDATETIME()
       OUTPUT INSERTED.id, INSERTED.user_id, INSERTED.name, INSERTED.description, INSERTED.dialect,
              INSERTED.schema_json, INSERTED.share_slug, INSERTED.is_public, INSERTED.created_at, INSERTED.updated_at
       WHERE id = @id AND user_id = @userId`,
      [
        ['name', sql.NVarChar(160), nextName],
        ['description', sql.NVarChar(sql.MAX), nextDescription],
        ['dialect', sql.NVarChar(20), nextDialect],
        ['schemaJson', sql.NVarChar(sql.MAX), nextSchemaJsonStr],
        ['id', sql.UniqueIdentifier, id],
        ['userId', sql.UniqueIdentifier, req.user.id],
      ]
    );

    return res.json({
      ok: true,
      project: serializeProject(updated.recordset[0]),
    });
  } catch (error) {
    return next(error);
  }
});

router.delete('/:id', async (req, res, next) => {
  try {
    const { id } = req.params;
    if (!UUID_REGEX.test(id)) {
      return res.status(400).json({ ok: false, message: 'Geçersiz proje kimliği.' });
    }

    const deleted = await query(
      `DELETE FROM dbo.projects
       OUTPUT DELETED.id
       WHERE id = @id AND user_id = @userId`,
      [
        ['id', sql.UniqueIdentifier, id],
        ['userId', sql.UniqueIdentifier, req.user.id],
      ]
    );

    if (deleted.recordset.length === 0) {
      return res.status(404).json({ ok: false, message: 'Silinecek proje bulunamadı.' });
    }

    return res.json({ ok: true, deletedId: deleted.recordset[0].id });
  } catch (error) {
    return next(error);
  }
});

router.post('/:id/share', async (req, res, next) => {
  try {
    const { id } = req.params;
    if (!UUID_REGEX.test(id)) {
      return res.status(400).json({ ok: false, message: 'Geçersiz proje kimliği.' });
    }

    const existingRes = await query(
      `SELECT id, name, share_slug, is_public
       FROM dbo.projects
       WHERE id = @id AND user_id = @userId`,
      [
        ['id', sql.UniqueIdentifier, id],
        ['userId', sql.UniqueIdentifier, req.user.id],
      ]
    );

    if (existingRes.recordset.length === 0) {
      return res.status(404).json({ ok: false, message: 'Proje bulunamadı.' });
    }

    const current = existingRes.recordset[0];
    const nextPublic =
      typeof req.body?.isPublic === 'boolean' ? req.body.isPublic : !Boolean(current.is_public);
    const nextSlug = current.share_slug || (nextPublic ? createShareSlug(current.name) : null);

    const updated = await query(
      `UPDATE dbo.projects
       SET is_public = @isPublic,
           share_slug = @shareSlug,
           updated_at = SYSUTCDATETIME()
       OUTPUT INSERTED.id, INSERTED.user_id, INSERTED.name, INSERTED.description, INSERTED.dialect,
              INSERTED.schema_json, INSERTED.share_slug, INSERTED.is_public, INSERTED.created_at, INSERTED.updated_at
       WHERE id = @id AND user_id = @userId`,
      [
        ['isPublic', sql.Bit, nextPublic ? 1 : 0],
        ['shareSlug', sql.NVarChar(64), nextSlug],
        ['id', sql.UniqueIdentifier, id],
        ['userId', sql.UniqueIdentifier, req.user.id],
      ]
    );

    return res.json({
      ok: true,
      project: serializeProject(updated.recordset[0]),
    });
  } catch (error) {
    return next(error);
  }
});

export default router;
