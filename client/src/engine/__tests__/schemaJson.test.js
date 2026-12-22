import { describe, expect, it } from 'vitest';
import { createInitialSchema } from '../../store/schemaConstants.js';
import { parseSchemaFromJson, serializeSchemaToJson } from '../schemaJson.js';

describe('schemaJson', () => {
  it('şemayı JSON olarak serileştirir ve doğrulamayla geri okur', () => {
    const starter = createInitialSchema();
    const json = serializeSchemaToJson(starter.tables, starter.relations, 'mysql');
    const parsed = parseSchemaFromJson(json);

    expect(parsed.dialect).toBe('mysql');
    expect(parsed.tables).toHaveLength(2);
    expect(parsed.relations).toHaveLength(1);
    expect(parsed.validation.hasBlockingErrors).toBe(false);
  });

  it('geçersiz veya eksik JSON girdiğinde anlaşılır Türkçe hata fırlatır', () => {
    expect(() => parseSchemaFromJson('')).toThrow('JSON metni boş olamaz.');
    expect(() => parseSchemaFromJson('{bozuk')).toThrow('Geçersiz JSON sözdizimi');
    expect(() => parseSchemaFromJson('{"tables": []}')).toThrow('en az bir tablo');
  });

  it('eksik alanlı tablolarda varsayılan değerleri ve doğrulama sonucunu döner', () => {
    const raw = JSON.stringify({
      tables: [
        {
          id: 't1',
          name: 'items',
          columns: [
            { id: 'c1', name: 'title', type: 'VARCHAR' },
            { id: 'c2', name: 'title', type: 'TEXT' },
          ],
        },
      ],
      relations: [],
    });

    const parsed = parseSchemaFromJson(raw);
    expect(parsed.tables[0].accent).toBe('navy');
    expect(parsed.validation.hasBlockingErrors).toBe(true);
    expect(parsed.validation.summary.danger).toBe(1);
  });
});
