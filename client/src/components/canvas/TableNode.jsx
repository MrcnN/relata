import { useState } from 'react';
import { Handle, Position } from '@xyflow/react';
import { KeyRound, Link2, MoreVertical, Plus, Table2, Trash2 } from 'lucide-react';
import { TABLE_ACCENT_MAP } from '../../store/schemaConstants.js';
import { useSchemaStore } from '../../store/useSchemaStore.js';

function formatColumnType(col) {
  return col.typeParam ? `${col.type}(${col.typeParam})` : col.type;
}

/**
 * React Flow üzerinde veritabanı tablosunu temsil eden özel düğüm bileşeni.
 * Kolon bazlı sol/sağ mavi (#2563eb) bağlantı tutamaçları ve lacivert (#0a1128) başlık içerir.
 */
export function TableNode({ id, data, selected }) {
  const [menuOpen, setMenuOpen] = useState(false);
  const theme = useSchemaStore((state) => state.theme);
  const addColumn = useSchemaStore((state) => state.addColumn);
  const setSelected = useSchemaStore((state) => state.setSelected);

  const table = data.table;
  const readOnly = Boolean(data.readOnly);
  const onRequestDelete = data.onRequestDelete;
  const accentInfo = TABLE_ACCENT_MAP[table.accent] || TABLE_ACCENT_MAP.navy;
  const isDarkCanvas = theme === 'dark';

  const handleAddColumn = (event) => {
    event.stopPropagation();
    addColumn(id);
    setSelected(id, 'table');
    setMenuOpen(false);
  };

  const handleOpenInspector = (event) => {
    event.stopPropagation();
    setSelected(id, 'table');
    setMenuOpen(false);
  };

  const handleDeleteClick = (event) => {
    event.stopPropagation();
    setMenuOpen(false);
    if (onRequestDelete) {
      onRequestDelete(table);
    }
  };

  return (
    <div
      className={[
        'min-w-[276px] max-w-[330px] rounded-xl border bg-relata-white transition-all duration-150',
        selected
          ? 'border-relata-blue ring-2 ring-relata-blue/30 shadow-[0_12px_30px_-8px_rgba(37,99,235,0.38)]'
          : isDarkCanvas
            ? 'border-relata-dark-grid shadow-[0_14px_30px_-10px_rgba(0,0,0,0.55)] hover:border-relata-blue/70'
            : 'border-relata-border-default shadow-md hover:border-relata-blue/60 hover:shadow-lg',
      ].join(' ')}
    >
      {/* Üst ince palet vurgu şeridi */}
      <div
        className="h-1.5 w-full rounded-t-[11px]"
        style={{ backgroundColor: accentInfo.hex }}
        aria-hidden="true"
      />

      {/* Lacivert (#0a1128) tablo başlığı */}
      <div className="relative flex items-center justify-between gap-2 border-b border-relata-dark-grid/60 bg-relata-navy px-3 py-2 text-relata-white">
        <div className="flex min-w-0 items-center gap-2">
          <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded bg-relata-dark-canvas text-relata-eyebrow">
            <Table2 className="h-3 w-3" aria-hidden="true" />
          </span>
          <span className="truncate font-mono text-xs font-bold tracking-tight">
            {table.name || 'adsiz_tablo'}
          </span>
        </div>

        <div className="nodrag flex shrink-0 items-center gap-1">
          <span
            title={`${table.columns.length} kolon`}
            className="rounded-full border border-relata-dark-grid/80 bg-relata-dark-canvas px-1.5 py-0.5 font-mono text-[10px] font-semibold text-relata-white/85"
          >
            {table.columns.length}
          </span>

          {!readOnly ? (
            <>
              <button
                type="button"
                onClick={handleAddColumn}
                title="Hızlı kolon ekle"
                aria-label="Hızlı kolon ekle"
                className="rounded-md p-1 text-relata-white/80 transition-colors hover:bg-relata-dark-canvas hover:text-relata-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-relata-blue"
              >
                <Plus className="h-3.5 w-3.5" aria-hidden="true" />
              </button>

              <button
                type="button"
                onClick={(event) => {
                  event.stopPropagation();
                  setMenuOpen((prev) => !prev);
                }}
                title="Tablo menüsü"
                aria-label="Tablo menüsü"
                aria-expanded={menuOpen}
                className="rounded-md p-1 text-relata-white/80 transition-colors hover:bg-relata-dark-canvas hover:text-relata-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-relata-blue"
              >
                <MoreVertical className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            </>
          ) : null}
        </div>

        {menuOpen ? (
          <div
            onClick={(event) => event.stopPropagation()}
            className="nodrag absolute right-2 top-full z-30 mt-1 w-44 overflow-hidden rounded-xl border border-relata-border-subtle bg-relata-white py-1 text-xs text-relata-text-body shadow-xl"
          >
            <button
              type="button"
              onClick={handleAddColumn}
              className="flex w-full items-center gap-2 px-3 py-2 text-left transition-colors hover:bg-relata-surface-hover"
            >
              <Plus className="h-3.5 w-3.5 text-relata-blue" aria-hidden="true" />
              <span>Kolon Ekle</span>
            </button>
            <button
              type="button"
              onClick={handleOpenInspector}
              className="flex w-full items-center gap-2 px-3 py-2 text-left transition-colors hover:bg-relata-surface-hover"
            >
              <Table2 className="h-3.5 w-3.5 text-relata-navy" aria-hidden="true" />
              <span>Inspector&apos;da Düzenle</span>
            </button>
            <div className="my-1 border-t border-relata-border-subtle" />
            <button
              type="button"
              onClick={handleDeleteClick}
              className="flex w-full items-center gap-2 px-3 py-2 text-left text-relata-red transition-colors hover:bg-callout-danger-bg"
            >
              <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Tabloyu Sil</span>
            </button>
          </div>
        ) : null}
      </div>

      {/* Kolon listesi */}
      <div className="divide-y divide-relata-border-subtle/80 rounded-b-xl bg-relata-white">
        {table.columns.length === 0 ? (
          <div className="px-3 py-4 text-center text-[11px] text-relata-text-secondary">
            Kolon yok — + ile ekleyin
          </div>
        ) : (
          table.columns.map((col, idx) => {
            const isLast = idx === table.columns.length - 1;
            const rowStripeClass =
              idx % 2 === 1 ? 'bg-relata-surface-panel/65' : 'bg-relata-white';

            return (
              <div
                key={col.id}
                className={[
                  'group relative flex items-center justify-between gap-3 px-3 py-1.5 text-xs transition-colors hover:bg-callout-info-bg/45',
                  rowStripeClass,
                  isLast ? 'rounded-b-[11px]' : '',
                ].join(' ')}
              >
                {/* Sol ve sağ kolon bazlı mavi (#2563eb) bağlantı tutamaçları */}
                <Handle
                  type="source"
                  position={Position.Left}
                  id={`${col.id}:left`}
                  className="!-left-[6px] !h-2.5 !w-2.5 !rounded-full !border-2 !border-relata-blue !bg-relata-white !shadow-sm transition-transform group-hover:!scale-125 hover:!bg-relata-blue"
                />
                <Handle
                  type="source"
                  position={Position.Right}
                  id={`${col.id}:right`}
                  className="!-right-[6px] !h-2.5 !w-2.5 !rounded-full !border-2 !border-relata-blue !bg-relata-white !shadow-sm transition-transform group-hover:!scale-125 hover:!bg-relata-blue"
                />

                <div className="flex min-w-0 items-center gap-1.5">
                  {col.isPk ? (
                    <span
                      title="Primary Key (PK)"
                      className="inline-flex shrink-0 items-center gap-0.5 rounded border border-callout-warning-border/35 bg-callout-warning-bg px-1 py-0.5 font-mono text-[9px] font-bold text-callout-warning-text"
                    >
                      <KeyRound className="h-2.5 w-2.5" aria-hidden="true" />
                      <span>PK</span>
                    </span>
                  ) : null}

                  {col.isFk ? (
                    <span
                      title="Foreign Key (FK)"
                      className="inline-flex shrink-0 items-center gap-0.5 rounded border border-relata-blue/30 bg-callout-info-bg px-1 py-0.5 font-mono text-[9px] font-bold text-relata-blue"
                    >
                      <Link2 className="h-2.5 w-2.5" aria-hidden="true" />
                      <span>FK</span>
                    </span>
                  ) : null}

                  {!col.isPk && !col.isFk ? (
                    <span className="ml-1 h-1.5 w-1.5 shrink-0 rounded-full bg-relata-border-default group-hover:bg-relata-blue/60" />
                  ) : null}

                  <span
                    className={[
                      'truncate font-mono text-[11px]',
                      col.isPk
                        ? 'font-bold text-relata-text-primary'
                        : 'font-medium text-relata-text-body',
                    ].join(' ')}
                  >
                    {col.name || 'adsiz_kolon'}
                  </span>

                  {!col.isNotNull ? (
                    <span
                      title="NULL değer alabilir"
                      className="font-mono text-[10px] text-relata-text-secondary"
                    >
                      ?
                    </span>
                  ) : null}
                </div>

                <div className="flex shrink-0 items-center gap-1">
                  {col.isAutoIncrement ? (
                    <span
                      title="IDENTITY / Otomatik Artan"
                      className="rounded border border-relata-border-subtle bg-relata-surface-panel px-1 py-0.5 font-mono text-[9px] font-semibold text-relata-text-secondary"
                    >
                      AI
                    </span>
                  ) : null}
                  {col.isUnique && !col.isPk ? (
                    <span className="rounded border border-callout-tip-border/35 bg-callout-tip-bg px-1 py-0.5 font-mono text-[9px] font-semibold text-callout-tip-text">
                      UQ
                    </span>
                  ) : null}
                  <span className="font-mono text-[10px] font-medium text-relata-text-secondary">
                    {formatColumnType(col)}
                  </span>
                </div>
              </div>
            );
          })
        )}
      </div>
    </div>
  );
}
