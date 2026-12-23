import { Router } from 'express';
import { query, sql, withTransaction } from '../db/pool.js';
import { requireAuth } from '../middleware/authMiddleware.js';

const router = Router({ mergeParams: true });
const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const VALID_DIALECTS = new Set(['postgres', 'mysql', 'tsql']);

function parseSchemaJson(raw) {
  try {
    const parsed = typeof raw === 'string' ? JSON.parse(raw) : raw;
    return {
      tables: Array.isArray(parsed?.tables) ? parsed.tables : [],
      relations: Array.isArray(parsed?.relations) ? parsed.relations : [],
    };
  } catch (error) {
    console.warn('Snapshot JSON ayrıştırılamadı:', error.message);
    return { tables: [], relations: [] };
  }
}

function serializeSnapshot(row) {
  const schema = parseSchemaJson(row.schema_json);
  return {
    id: row.id,
    projectId: row.project_id,
    label: row.label,
    dialect: row.dialect,
    schemaJson: schema,
    tableCount: schema.tables.length,
    relationCount: schema.relations.length,
    createdAt: row.created_at,
  };
}

async function verifyProjectOwnership(projectId, userId) {
  if (!UUID_REGEX.test(projectId)) {
    return { errorStatus: 400, errorMessage: 'Geçersiz proje kimliği.' };
  }

  const found = await query(
    `SELECT id, user_id, name, description, dialect, schema_json
     FROM dbo.projects
     WHERE id = @projectId AND user_id = @userId`,
    [
      ['projectId', sql.UniqueIdentifier, projectId],
      ['userId', sql.UniqueIdentifier, userId],
    ]
  );

  if (found.recordset.length === 0) {
    return { errorStatus: 404, errorMessage: 'Proje bulunamadı.' };
  }

  return { project: found.recordset[0] };
}

router.use(requireAuth);

router.get('/', async (req, res, next) => {
  try {
    const { projectId } = req.params;
    const ownership = await verifyProjectOwnership(projectId, req.user.id);
    if (ownership.errorStatus) {
      return res.status(ownership.errorStatus).json({ ok: false, message: ownership.errorMessage });
    }

    const result = await query(
      `SELECT id, project_id, label, dialect, schema_json, created_at
       FROM dbo.project_snapshots
       WHERE project_id = @projectId
       ORDER BY created_at DESC`,
      [['projectId', sql.UniqueIdentifier, projectId]]
    );

    return res.json({
      ok: true,
      snapshots: result.recordset.map(serializeSnapshot),
    });
  } catch (error) {
    return next(error);
  }
});

router.post('/', async (req, res, next) => {
  try {
    const { projectId } = req.params;
    const ownership = await verifyProjectOwnership(projectId, req.user.id);
    if (ownership.errorStatus) {
      return res.status(ownership.errorStatus).json({ ok: false, message: ownership.errorMessage });
    }

    const label = String(req.body?.label || '').trim() || 'Anlık Görüntü';
    const rawDialect = req.body?.dialect || ownership.project.dialect;
    const dialect = VALID_DIALECTS.has(rawDialect) ? rawDialect : 'tsql';
    const schemaStr = req.body?.schemaJson
      ? JSON.stringify(parseSchemaJson(req.body.schemaJson))
      : ownership.project.schema_json;

    const inserted = await query(
      `INSERT INTO dbo.project_snapshots (project_id, created_by, label, dialect, schema_json)
       OUTPUT INSERTED.id, INSERTED.project_id, INSERTED.label, INSERTED.dialect, INSERTED.schema_json, INSERTED.created_at
       VALUES (@projectId, @createdBy, @label, @dialect, @schemaJson)`,
      [
        ['projectId', sql.UniqueIdentifier, projectId],
        ['createdBy', sql.UniqueIdentifier, req.user.id],
        ['label', sql.NVarChar(160), label],
        ['dialect', sql.NVarChar(20), dialect],
        ['schemaJson', sql.NVarChar(sql.MAX), schemaStr],
      ]
    );

    return res.status(201).json({
      ok: true,
      snapshot: serializeSnapshot(inserted.recordset[0]),
    });
  } catch (error) {
    return next(error);
  }
});

router.post('/:snapshotId/restore', async (req, res, next) => {
  try {
    const { projectId, snapshotId } = req.params;
    if (!UUID_REGEX.test(snapshotId)) {
      return res.status(400).json({ ok: false, message: 'Geçersiz sürüm kimliği.' });
    }

    const ownership = await verifyProjectOwnership(projectId, req.user.id);
    if (ownership.errorStatus) {
      return res.status(ownership.errorStatus).json({ ok: false, message: ownership.errorMessage });
    }

    const outcome = await withTransaction(async (runTx) => {
      const targetSnapRes = await runTx(
        `SELECT id, project_id, label, dialect, schema_json, created_at
         FROM dbo.project_snapshots
         WHERE id = @snapshotId AND project_id = @projectId`,
        [
          ['snapshotId', sql.UniqueIdentifier, snapshotId],
          ['projectId', sql.UniqueIdentifier, projectId],
        ]
      );

      if (targetSnapRes.recordset.length === 0) {
        return null;
      }

      const targetSnap = targetSnapRes.recordset[0];

      // Geri dönmeden önce mevcut aktif durumu otomatik yedekle
      const currentProj = ownership.project;
      await runTx(
        `INSERT INTO dbo.project_snapshots (project_id, created_by, label, dialect, schema_json)
         VALUES (@projectId, @createdBy, @label, @dialect, @schemaJson)`,
        [
          ['projectId', sql.UniqueIdentifier, projectId],
          ['createdBy', sql.UniqueIdentifier, req.user.id],
          ['label', sql.NVarChar(160), `Otomatik Yedek (${targetSnap.label} öncesi)`],
          ['dialect', sql.NVarChar(20), currentProj.dialect],
          ['schemaJson', sql.NVarChar(sql.MAX), currentProj.schema_json],
        ]
      );

      const updatedProjRes = await runTx(
        `UPDATE dbo.projects
         SET dialect = @dialect,
             schema_json = @schemaJson,
             updated_at = SYSUTCDATETIME()
         OUTPUT INSERTED.id, INSERTED.user_id, INSERTED.name, INSERTED.description, INSERTED.dialect,
                INSERTED.schema_json, INSERTED.share_slug, INSERTED.is_public, INSERTED.created_at, INSERTED.updated_at
         WHERE id = @projectId AND user_id = @userId`,
        [
          ['dialect', sql.NVarChar(20), targetSnap.dialect],
          ['schemaJson', sql.NVarChar(sql.MAX), targetSnap.schema_json],
          ['projectId', sql.UniqueIdentifier, projectId],
          ['userId', sql.UniqueIdentifier, req.user.id],
        ]
      );

      const allSnapshotsRes = await runTx(
        `SELECT id, project_id, label, dialect, schema_json, created_at
         FROM dbo.project_snapshots
         WHERE project_id = @projectId
         ORDER BY created_at DESC`,
        [['projectId', sql.UniqueIdentifier, projectId]]
      );

      return {
        projectRow: updatedProjRes.recordset[0],
        snapshots: allSnapshotsRes.recordset.map(serializeSnapshot),
      };
    });

    if (!outcome) {
      return res.status(404).json({ ok: false, message: 'Seçilen sürüm bulunamadı.' });
    }

    const row = outcome.projectRow;
    const schema = parseSchemaJson(row.schema_json);

    return res.json({
      ok: true,
      project: {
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
      },
      snapshots: outcome.snapshots,
    });
  } catch (error) {
    return next(error);
  }
});

router.delete('/:snapshotId', async (req, res, next) => {
  try {
    const { projectId, snapshotId } = req.params;
    if (!UUID_REGEX.test(snapshotId)) {
      return res.status(400).json({ ok: false, message: 'Geçersiz sürüm kimliği.' });
    }

    const ownership = await verifyProjectOwnership(projectId, req.user.id);
    if (ownership.errorStatus) {
      return res.status(ownership.errorStatus).json({ ok: false, message: ownership.errorMessage });
    }

    const deleted = await query(
      `DELETE FROM dbo.project_snapshots
       OUTPUT DELETED.id
       WHERE id = @snapshotId AND project_id = @projectId`,
      [
        ['snapshotId', sql.UniqueIdentifier, snapshotId],
        ['projectId', sql.UniqueIdentifier, projectId],
      ]
    );

    if (deleted.recordset.length === 0) {
      return res.status(404).json({ ok: false, message: 'Silinecek sürüm bulunamadı.' });
    }

    return res.json({ ok: true, deletedId: deleted.recordset[0].id });
  } catch (error) {
    return next(error);
  }
});

export default router;
