import { Router } from 'express';
import { query } from '../db/pool.js';

const router = Router();

function parseSchemaJson(raw) {
  try {
    const parsed = typeof raw === 'string' ? JSON.parse(raw) : raw;
    return {
      tables: Array.isArray(parsed?.tables) ? parsed.tables : [],
      relations: Array.isArray(parsed?.relations) ? parsed.relations : [],
    };
  } catch (error) {
    console.warn('Şablon JSON ayrıştırılamadı:', error.message);
    return { tables: [], relations: [] };
  }
}

router.get('/', async (_req, res, next) => {
  try {
    const result = await query(
      `SELECT id, slug, name, category, description, dialect, schema_json, sort_order
       FROM dbo.schema_templates
       ORDER BY sort_order ASC, name ASC`
    );

    const templates = result.recordset.map((row) => {
      const schema = parseSchemaJson(row.schema_json);
      return {
        id: row.id,
        slug: row.slug,
        name: row.name,
        category: row.category,
        description: row.description || '',
        dialect: row.dialect,
        schemaJson: schema,
        tableCount: schema.tables.length,
        relationCount: schema.relations.length,
      };
    });

    res.json({ ok: true, templates });
  } catch (error) {
    next(error);
  }
});

export default router;
