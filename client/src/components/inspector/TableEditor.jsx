import { ArrowDown, ArrowUp, ChevronDown, ChevronRight, Plus, Trash2 } from 'lucide-react';
import { useState } from 'react';
import {
  COLUMN_TYPES,
  PARAM_SUPPORTED_TYPES,
  TABLE_ACCENTS,
  TYPE_PARAM_PLACEHOLDERS,
} from '../../store/schemaConstants.js';
import { useSchemaStore } from '../../store/useSchemaStore.js';
import { Badge, Button } from '../ui/index.js';

const INPUT_CLASS =
  'w-full rounded-md border border-relata-border-default bg-relata-white px-2.5 py-1.5 text-xs text-relata-text-primary transition-colors focus:border-relata-blue focus:outline-none focus:ring-2 focus:ring-relata-blue/25';

function ColumnFlagToggle({ label, active, activeClass, onClick }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={active}
      className={[
        'rounded border px-2 py-0.5 font-mono text-[10px] font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-relata-blue',
        active
          ? activeClass
          : 'border-relata-border-default bg-relata-white text-relata-text-secondary hover:bg-relata-surface-hover',
      ].join(' ')}
    >
      {label}
    </button>
  );
}

/**
 * Seçili tablonun adı, palet renk vurgusu, kolonları ve silme işlemini düzenler.
 * @param {object} props
 * @param {object} props.table
 * @param {(table: object) => void} props.onRequestDelete
 */
export function TableEditor({ table, onRequestDelete }) {
  const [expandedColId, setExpandedColId] = useState(null);

  const renameTable = useSchemaStore((state) => state.renameTable);
  const setTableAccent = useSchemaStore((state) => state.setTableAccent);
  const addColumn = useSchemaStore((state) => state.addColumn);
  const updateColumn = useSchemaStore((state) => state.updateColumn);
  const moveColumn = useSchemaStore((state) => state.moveColumn);
  const deleteColumn = useSchemaStore((state) => state.deleteColumn);

  return (
    <div className="space-y-4">
      {/* Tablo Temel Bilgileri */}
      <section className="space-y-3 rounded-lg border border-relata-border-subtle bg-relata-white p-3.5">
        <div>
          <label
            htmlFor="inspector-table-name"
            className="block text-[11px] font-semibold uppercase tracking-wider text-relata-text-secondary"
          >
            Tablo Adı
          </label>
          <input
            id="inspector-table-name"
            type="text"
            value={table.name}
            onChange={(event) => renameTable(table.id, event.target.value)}
            placeholder="ornek_tablo"
            className={`${INPUT_CLASS} mt-1.5 font-mono font-semibold`}
          />
        </div>

        <div>
          <span className="block text-[11px] font-semibold uppercase tracking-wider text-relata-text-secondary">
            Başlık Renk Vurgusu
          </span>
          <div className="mt-1.5 flex items-center gap-2">
            {TABLE_ACCENTS.map((accent) => {
              const isSelected = (table.accent || 'navy') === accent.id;
              return (
                <button
                  key={accent.id}
                  type="button"
                  title={accent.label}
                  aria-label={`Başlık rengi: ${accent.label}`}
                  aria-pressed={isSelected}
                  onClick={() => setTableAccent(table.id, accent.id)}
                  className={[
                    'h-6 w-6 rounded-full border-2 transition-transform focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-relata-blue focus-visible:ring-offset-2',
                    isSelected
                      ? 'scale-110 border-relata-blue ring-2 ring-relata-blue/30'
                      : 'border-relata-white shadow-sm hover:scale-105',
                  ].join(' ')}
                  style={{ backgroundColor: accent.hex }}
                />
              );
            })}
          </div>
        </div>
      </section>

      {/* Kolon Listesi ve Düzenleyici */}
      <section className="rounded-lg border border-relata-border-subtle bg-relata-white p-3.5">
        <div className="flex items-center justify-between gap-2">
          <h3 className="text-[11px] font-semibold uppercase tracking-wider text-relata-text-secondary">
            Kolonlar ({table.columns.length})
          </h3>
          <Button variant="secondary" size="sm" onClick={() => addColumn(table.id)}>
            <Plus className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Kolon Ekle</span>
          </Button>
        </div>

        <div className="mt-3 space-y-2">
          {table.columns.length === 0 ? (
            <p className="py-3 text-center text-xs text-relata-text-secondary">
              Bu tabloda henüz kolon yok.
            </p>
          ) : (
            table.columns.map((col, idx) => {
              const isExpanded = expandedColId === col.id;
              const supportsParam = PARAM_SUPPORTED_TYPES.has(col.type);

              return (
                <div
                  key={col.id}
                  className={[
                    'rounded-lg border transition-colors',
                    isExpanded
                      ? 'border-relata-blue bg-relata-surface-panel'
                      : 'border-relata-border-subtle bg-relata-white',
                  ].join(' ')}
                >
                  <div className="flex items-center justify-between gap-1.5 px-2.5 py-2">
                    <button
                      type="button"
                      onClick={() => setExpandedColId(isExpanded ? null : col.id)}
                      className="flex min-w-0 flex-1 items-center gap-1.5 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-relata-blue"
                    >
                      {isExpanded ? (
                        <ChevronDown className="h-3.5 w-3.5 shrink-0 text-relata-blue" />
                      ) : (
                        <ChevronRight className="h-3.5 w-3.5 shrink-0 text-relata-text-secondary" />
                      )}
                      <span className="truncate font-mono text-xs font-semibold text-relata-text-primary">
                        {col.name || 'adsiz_kolon'}
                      </span>
                      <span className="shrink-0 font-mono text-[10px] text-relata-text-secondary">
                        {col.typeParam ? `${col.type}(${col.typeParam})` : col.type}
                      </span>
                    </button>

                    <div className="flex shrink-0 items-center gap-0.5">
                      {col.isPk ? <Badge variant="pk" className="mr-0.5" /> : null}
                      {col.isFk ? <Badge variant="fk" className="mr-0.5" /> : null}

                      <button
                        type="button"
                        disabled={idx === 0}
                        onClick={() => moveColumn(table.id, col.id, 'up')}
                        title="Yukarı taşı"
                        aria-label="Kolonu yukarı taşı"
                        className="rounded p-1 text-relata-text-secondary hover:bg-relata-surface-hover hover:text-relata-text-primary disabled:opacity-30"
                      >
                        <ArrowUp className="h-3 w-3" aria-hidden="true" />
                      </button>

                      <button
                        type="button"
                        disabled={idx === table.columns.length - 1}
                        onClick={() => moveColumn(table.id, col.id, 'down')}
                        title="Aşağı taşı"
                        aria-label="Kolonu aşağı taşı"
                        className="rounded p-1 text-relata-text-secondary hover:bg-relata-surface-hover hover:text-relata-text-primary disabled:opacity-30"
                      >
                        <ArrowDown className="h-3 w-3" aria-hidden="true" />
                      </button>

                      <button
                        type="button"
                        onClick={() => deleteColumn(table.id, col.id)}
                        title="Kolonu sil"
                        aria-label="Kolonu sil"
                        className="rounded p-1 text-relata-text-secondary hover:bg-callout-danger-bg hover:text-relata-red"
                      >
                        <Trash2 className="h-3 w-3" aria-hidden="true" />
                      </button>
                    </div>
                  </div>

                  {isExpanded ? (
                    <div className="space-y-2.5 border-t border-relata-border-subtle px-2.5 py-2.5">
                      <div>
                        <label className="block text-[10px] font-semibold uppercase tracking-wider text-relata-text-secondary">
                          Kolon Adı
                        </label>
                        <input
                          type="text"
                          value={col.name}
                          onChange={(event) =>
                            updateColumn(table.id, col.id, { name: event.target.value })
                          }
                          className={`${INPUT_CLASS} mt-1 font-mono`}
                        />
                      </div>

                      <div className="grid grid-cols-2 gap-2">
                        <div>
                          <label className="block text-[10px] font-semibold uppercase tracking-wider text-relata-text-secondary">
                            Veri Tipi
                          </label>
                          <select
                            value={col.type}
                            onChange={(event) => {
                              const nextType = event.target.value;
                              updateColumn(table.id, col.id, {
                                type: nextType,
                                typeParam: PARAM_SUPPORTED_TYPES.has(nextType)
                                  ? col.typeParam || TYPE_PARAM_PLACEHOLDERS[nextType] || ''
                                  : '',
                              });
                            }}
                            className={`${INPUT_CLASS} mt-1 font-mono`}
                          >
                            {COLUMN_TYPES.map((typeName) => (
                              <option key={typeName} value={typeName}>
                                {typeName}
                              </option>
                            ))}
                          </select>
                        </div>

                        <div>
                          <label className="block text-[10px] font-semibold uppercase tracking-wider text-relata-text-secondary">
                            Uzunluk / Parametre
                          </label>
                          <input
                            type="text"
                            disabled={!supportsParam}
                            value={supportsParam ? col.typeParam || '' : ''}
                            placeholder={TYPE_PARAM_PLACEHOLDERS[col.type] || '—'}
                            onChange={(event) =>
                              updateColumn(table.id, col.id, { typeParam: event.target.value })
                            }
                            className={`${INPUT_CLASS} mt-1 font-mono disabled:bg-relata-surface-hover disabled:text-relata-text-secondary`}
                          />
                        </div>
                      </div>

                      <div>
                        <span className="block text-[10px] font-semibold uppercase tracking-wider text-relata-text-secondary">
                          Kısıtlar
                        </span>
                        <div className="mt-1.5 flex flex-wrap gap-1.5">
                          <ColumnFlagToggle
                            label="PK"
                            active={col.isPk}
                            activeClass="border-relata-navy bg-relata-navy text-relata-white"
                            onClick={() => updateColumn(table.id, col.id, { isPk: !col.isPk })}
                          />
                          <ColumnFlagToggle
                            label="FK"
                            active={col.isFk}
                            activeClass="border-relata-blue bg-relata-blue text-relata-white"
                            onClick={() => updateColumn(table.id, col.id, { isFk: !col.isFk })}
                          />
                          <ColumnFlagToggle
                            label="UNIQUE"
                            active={col.isUnique}
                            activeClass="border-callout-tip-border bg-callout-tip-bg text-callout-tip-text"
                            onClick={() =>
                              updateColumn(table.id, col.id, { isUnique: !col.isUnique })
                            }
                          />
                          <ColumnFlagToggle
                            label="NOT NULL"
                            active={col.isNotNull}
                            activeClass="border-relata-text-body bg-relata-text-body text-relata-white"
                            onClick={() =>
                              updateColumn(table.id, col.id, { isNotNull: !col.isNotNull })
                            }
                          />
                          <ColumnFlagToggle
                            label="INDEX"
                            active={Boolean(col.isIndexed)}
                            activeClass="border-callout-info-border bg-callout-info-bg text-callout-info-text"
                            onClick={() =>
                              updateColumn(table.id, col.id, {
                                isIndexed: !col.isIndexed,
                              })
                            }
                          />
                          <ColumnFlagToggle
                            label="AUTO INC"
                            active={Boolean(col.isAutoIncrement)}
                            activeClass="border-relata-dark-grid bg-relata-dark-canvas text-relata-white"
                            onClick={() =>
                              updateColumn(table.id, col.id, {
                                isAutoIncrement: !col.isAutoIncrement,
                              })
                            }
                          />
                        </div>
                      </div>

                      <div>
                        <label className="block text-[10px] font-semibold uppercase tracking-wider text-relata-text-secondary">
                          DEFAULT Değeri
                        </label>
                        <input
                          type="text"
                          value={col.defaultValue || ''}
                          placeholder="ör. NOW(), 0, 'pending'"
                          onChange={(event) =>
                            updateColumn(table.id, col.id, { defaultValue: event.target.value })
                          }
                          className={`${INPUT_CLASS} mt-1 font-mono`}
                        />
                      </div>
                    </div>
                  ) : null}
                </div>
              );
            })
          )}
        </div>
      </section>

      {/* Tehlike Alanı: Kırmızı Tehlike Butonu + Onay Modalı */}
      <section className="rounded-lg border border-callout-danger-border/30 bg-relata-white p-3.5">
        <h3 className="text-[11px] font-semibold uppercase tracking-wider text-callout-danger-text">
          Tehlikeli İşlem
        </h3>
        <p className="mt-1 text-xs text-relata-text-secondary">
          Tabloyu silmek ilişkili yabancı anahtar bağlantılarını da kaldırır.
        </p>
        <Button
          variant="danger"
          size="sm"
          fullWidth
          className="mt-2.5"
          onClick={() => onRequestDelete(table)}
        >
          <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
          <span>Tabloyu Sil</span>
        </Button>
      </section>
    </div>
  );
}
