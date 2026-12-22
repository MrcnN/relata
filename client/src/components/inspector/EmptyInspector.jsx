import { GitBranch, Plus, Table2 } from 'lucide-react';
import { TABLE_ACCENT_MAP } from '../../store/schemaConstants.js';
import { useSchemaStore } from '../../store/useSchemaStore.js';
import { Badge, Button } from '../ui/index.js';

/**
 * Tuvalde hiçbir tablo veya ilişki seçili olmadığında sağ Inspector'da gösterilen özet panel.
 */
export function EmptyInspector() {
  const tables = useSchemaStore((state) => state.tables);
  const relations = useSchemaStore((state) => state.relations);
  const addTable = useSchemaStore((state) => state.addTable);
  const setSelected = useSchemaStore((state) => state.setSelected);

  return (
    <div className="space-y-4">
      <section className="rounded-lg border border-relata-border-subtle bg-relata-white p-3.5">
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-xs font-semibold uppercase tracking-wider text-relata-text-secondary">
            Şema Özeti
          </h2>
          <Button variant="primary" size="sm" onClick={() => addTable()}>
            <Plus className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Tablo Ekle</span>
          </Button>
        </div>

        <div className="mt-3 grid grid-cols-2 gap-2">
          <div className="rounded-md border border-relata-border-subtle bg-relata-surface-panel px-3 py-2">
            <div className="flex items-center gap-1.5 text-[11px] text-relata-text-secondary">
              <Table2 className="h-3.5 w-3.5 text-relata-navy" aria-hidden="true" />
              <span>Tablolar</span>
            </div>
            <p className="mt-0.5 font-mono text-base font-bold text-relata-text-primary">
              {tables.length}
            </p>
          </div>
          <div className="rounded-md border border-relata-border-subtle bg-relata-surface-panel px-3 py-2">
            <div className="flex items-center gap-1.5 text-[11px] text-relata-text-secondary">
              <GitBranch className="h-3.5 w-3.5 text-relata-blue" aria-hidden="true" />
              <span>İlişkiler</span>
            </div>
            <p className="mt-0.5 font-mono text-base font-bold text-relata-text-primary">
              {relations.length}
            </p>
          </div>
        </div>
      </section>

      <section className="rounded-lg border border-relata-border-subtle bg-relata-white p-3.5">
        <h2 className="text-xs font-semibold uppercase tracking-wider text-relata-text-secondary">
          Tablolar
        </h2>

        {tables.length === 0 ? (
          <p className="mt-2 text-xs text-relata-text-secondary">
            Henüz tablo yok. &quot;Tablo Ekle&quot; butonuyla ilk tablonuzu oluşturabilirsiniz.
          </p>
        ) : (
          <ul className="mt-2 divide-y divide-relata-border-subtle">
            {tables.map((table) => {
              const accent = TABLE_ACCENT_MAP[table.accent] || TABLE_ACCENT_MAP.navy;
              return (
                <li key={table.id}>
                  <button
                    type="button"
                    onClick={() => setSelected(table.id, 'table')}
                    className="flex w-full items-center justify-between gap-2 rounded-md px-2 py-1.5 text-left text-xs transition-colors hover:bg-relata-surface-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-relata-blue"
                  >
                    <span className="flex min-w-0 items-center gap-2">
                      <span
                        className="h-2.5 w-2.5 shrink-0 rounded-full"
                        style={{ backgroundColor: accent.hex }}
                        aria-hidden="true"
                      />
                      <span className="truncate font-mono font-medium text-relata-text-primary">
                        {table.name}
                      </span>
                    </span>
                    <span className="shrink-0 font-mono text-[10px] text-relata-text-secondary">
                      {table.columns.length} kolon
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
        )}
      </section>

      <section className="rounded-lg border border-relata-border-subtle bg-relata-white p-3.5">
        <h2 className="text-xs font-semibold uppercase tracking-wider text-relata-text-secondary">
          Kısıt Rozetleri
        </h2>
        <div className="mt-2.5 flex flex-wrap gap-2">
          <Badge variant="pk" />
          <Badge variant="fk" />
          <Badge variant="unique" />
          <Badge variant="notNull" />
        </div>
        <p className="mt-2 text-xs leading-relaxed text-relata-text-secondary">
          Kolon tutamaçlarını (<span className="font-medium text-relata-blue">mavi daireler</span>)
          sürükleyerek tablolar arasında FK ilişkisi kurabilirsiniz.
        </p>
      </section>
    </div>
  );
}
