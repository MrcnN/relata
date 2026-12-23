export const COLUMN_TYPES = [
  'INT',
  'BIGINT',
  'VARCHAR',
  'TEXT',
  'UUID',
  'BOOLEAN',
  'DECIMAL',
  'TIMESTAMP',
  'JSONB',
];

export const PARAM_SUPPORTED_TYPES = new Set(['VARCHAR', 'DECIMAL']);

export const TYPE_PARAM_PLACEHOLDERS = {
  VARCHAR: '255',
  DECIMAL: '10,2',
};

export const TABLE_ACCENTS = [
  { id: 'navy', label: 'Lacivert', hex: '#0a1128' },
  { id: 'blue', label: 'Mavi', hex: '#1e40af' },
  { id: 'green', label: 'Yeşil', hex: '#166534' },
  { id: 'amber', label: 'Kehribar', hex: '#92400e' },
  { id: 'slate', label: 'Arduvaz', hex: '#374151' },
];

export const TABLE_ACCENT_MAP = Object.fromEntries(TABLE_ACCENTS.map((item) => [item.id, item]));

export const CARDINALITIES = ['1:1', '1:N', 'N:M'];

export const FK_ACTIONS = ['NO ACTION', 'CASCADE', 'SET NULL', 'RESTRICT'];

/**
 * Mevcut isimler arasında çakışmayan benzersiz tablo/kolon adı üretir.
 * @param {string} baseName
 * @param {string[]} existingNames
 */
export function makeUniqueName(baseName, existingNames) {
  const taken = new Set(existingNames.map((n) => n.toLowerCase()));
  if (!taken.has(baseName.toLowerCase())) return baseName;

  let suffix = 2;
  while (taken.has(`${baseName}_${suffix}`.toLowerCase())) {
    suffix += 1;
  }
  return `${baseName}_${suffix}`;
}

/**
 * Kalıcı UUID kimliğine sahip yeni bir kolon nesnesi oluşturur.
 */
export function createColumn(overrides = {}) {
  return {
    id: crypto.randomUUID(),
    name: 'yeni_kolon',
    type: 'VARCHAR',
    typeParam: '255',
    isPk: false,
    isFk: false,
    isUnique: false,
    isNotNull: false,
    isIndexed: false,
    isAutoIncrement: false,
    defaultValue: '',
    ...overrides,
  };
}

/**
 * Varsayılan `id` PK kolonuna sahip yeni bir tablo nesnesi oluşturur.
 */
export function createTable({ name = 'yeni_tablo', position = { x: 160, y: 120 }, accent = 'navy', columns } = {}) {
  return {
    id: crypto.randomUUID(),
    name,
    accent,
    position,
    columns: columns || [
      createColumn({
        name: 'id',
        type: 'UUID',
        typeParam: '',
        isPk: true,
        isNotNull: true,
      }),
    ],
  };
}

/**
 * Geçmiş yığını ve immutable güncellemeler için şema verisini derin kopyalar.
 */
export function cloneSchemaSnapshot(tables, relations) {
  return {
    tables: tables.map((table) => ({
      ...table,
      position: { ...table.position },
      columns: table.columns.map((col) => ({ ...col })),
    })),
    relations: relations.map((rel) => ({ ...rel })),
  };
}
