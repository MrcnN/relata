import { createColumn, createTable } from '../store/schemaConstants.js';
import { validateSchema } from './schemaValidator.js';

const VALID_ACCENTS = new Set(['navy', 'blue', 'green', 'amber', 'slate']);
const VALID_CARDINALITIES = new Set(['1:1', '1:N', 'N:M']);
const VALID_ACTIONS = new Set(['NO ACTION', 'CASCADE', 'SET NULL', 'RESTRICT']);

const VALID_DIALECTS = new Set(['postgres', 'mysql', 'tsql']);

/**
 * Mevcut şema durumunu dışa aktarım için biçimli JSON metnine serileştirir.
 */
export function serializeSchemaToJson(tables = [], relations = [], dialect = 'postgres') {
  return JSON.stringify(
    {
      version: 1,
      app: 'relata',
      exportedAt: new Date().toISOString(),
      dialect: VALID_DIALECTS.has(dialect) ? dialect : 'postgres',
      tables,
      relations,
    },
    null,
    2
  );
}

/**
 * JSON metnini ayrıştırır, şema yapısını normalize eder ve doğrulama sonucunu döner.
 * @param {string} jsonText
 */
export function parseSchemaFromJson(jsonText) {
  if (!jsonText || !String(jsonText).trim()) {
    throw new Error('JSON metni boş olamaz.');
  }

  let parsed;
  try {
    parsed = JSON.parse(String(jsonText));
  } catch (error) {
    throw new Error(`Geçersiz JSON sözdizimi: ${error.message}`);
  }

  if (!parsed || typeof parsed !== 'object' || !Array.isArray(parsed.tables)) {
    throw new Error('JSON şeması içinde geçerli bir "tables" dizisi bulunamadı.');
  }

  if (parsed.tables.length === 0) {
    throw new Error('İçe aktarılacak JSON şemasında en az bir tablo olmalıdır.');
  }

  const tables = parsed.tables.map((rawTable, idx) => {
    if (!rawTable || typeof rawTable !== 'object') {
      throw new Error(`${idx + 1}. tablo nesnesi geçersiz.`);
    }

    const columns = Array.isArray(rawTable.columns)
      ? rawTable.columns.map((rawCol) =>
          createColumn({
            id: typeof rawCol?.id === 'string' && rawCol.id ? rawCol.id : crypto.randomUUID(),
            name: typeof rawCol?.name === 'string' ? rawCol.name : 'kolon',
            type: typeof rawCol?.type === 'string' ? rawCol.type.toUpperCase() : 'VARCHAR',
            typeParam: rawCol?.typeParam != null ? String(rawCol.typeParam) : '',
            isPk: Boolean(rawCol?.isPk),
            isFk: Boolean(rawCol?.isFk),
            isUnique: Boolean(rawCol?.isUnique),
            isNotNull: Boolean(rawCol?.isNotNull),
            isIndexed: Boolean(rawCol?.isIndexed),
            isAutoIncrement: Boolean(rawCol?.isAutoIncrement),
            defaultValue: rawCol?.defaultValue != null ? String(rawCol.defaultValue) : '',
          })
        )
      : [];

    const posX = Number.isFinite(rawTable?.position?.x) ? rawTable.position.x : 80 + idx * 320;
    const posY = Number.isFinite(rawTable?.position?.y) ? rawTable.position.y : 80;

    return createTable({
      name: typeof rawTable.name === 'string' ? rawTable.name : `tablo_${idx + 1}`,
      accent: VALID_ACCENTS.has(rawTable.accent) ? rawTable.accent : 'navy',
      position: { x: posX, y: posY },
      columns,
    });
  });

  // Orijinal tablo ID'lerini koru (varsa)
  tables.forEach((table, idx) => {
    const rawId = parsed.tables[idx]?.id;
    if (typeof rawId === 'string' && rawId.trim()) {
      table.id = rawId;
    }
  });

  const relations = Array.isArray(parsed.relations)
    ? parsed.relations
        .filter((rel) => rel && typeof rel === 'object')
        .map((rel) => ({
          id: typeof rel.id === 'string' && rel.id ? rel.id : crypto.randomUUID(),
          sourceTableId: String(rel.sourceTableId || ''),
          sourceColumnId: String(rel.sourceColumnId || ''),
          targetTableId: String(rel.targetTableId || ''),
          targetColumnId: String(rel.targetColumnId || ''),
          cardinality: VALID_CARDINALITIES.has(rel.cardinality) ? rel.cardinality : '1:N',
          onDelete: VALID_ACTIONS.has(rel.onDelete) ? rel.onDelete : 'NO ACTION',
          onUpdate: VALID_ACTIONS.has(rel.onUpdate) ? rel.onUpdate : 'NO ACTION',
        }))
    : [];

  const dialect = VALID_DIALECTS.has(parsed.dialect) ? parsed.dialect : 'postgres';
  const validation = validateSchema(tables, relations);

  return { tables, relations, dialect, validation };
}
