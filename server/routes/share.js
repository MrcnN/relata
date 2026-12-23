import { Router } from 'express';
import { query, sql } from '../db/pool.js';

const router = Router();

function parseSchemaJson(raw) {
  try {
    const parsed = typeof raw === 'string' ? JSON.parse(raw) : raw;
    return {
      tables: Array.isArray(parsed?.tables) ? parsed.tables : [],
      relations: Array.isArray(parsed?.relations) ? parsed.relations : [],
    };
  } catch (error) {
    console.warn('Paylaşılan şema JSON ayrıştırılamadı:', error.message);
    return { tables: [], relations: [] };
  }
}

router.get('/:slug', async (req, res, next) => {
  try {
    const slug = String(req.params.slug || '').trim();
    if (!slug || !/^[a-z0-9-]+$/i.test(slug)) {
      return res.status(400).json({ ok: false, message: 'Geçersiz paylaşım bağlantısı.' });
    }

    const result = await query(
      `SELECT p.id, p.name, p.description, p.dialect, p.schema_json, p.share_slug, p.updated_at, u.name AS owner_name
       FROM dbo.projects p
       INNER JOIN dbo.users u ON u.id = p.user_id
       WHERE p.share_slug = @slug AND p.is_public = 1`,
      [['slug', sql.NVarChar(64), slug]]
    );

    if (result.recordset.length === 0) {
      return res.status(404).json({
        ok: false,
        message: 'Bu paylaşım bağlantısı geçersiz veya herkese açık paylaşım kapatılmış.',
      });
    }

    const row = result.recordset[0];
    const schema = parseSchemaJson(row.schema_json);

    return res.json({
      ok: true,
      project: {
        id: row.id,
        name: row.name,
        description: row.description || '',
        dialect: row.dialect,
        schemaJson: schema,
        tableCount: schema.tables.length,
        relationCount: schema.relations.length,
        shareSlug: row.share_slug,
        ownerName: row.owner_name,
        updatedAt: row.updated_at,
      },
    });
  } catch (error) {
    return next(error);
  }
});

export default router;
