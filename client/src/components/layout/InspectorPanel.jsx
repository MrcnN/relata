import { ShieldCheck, SlidersHorizontal, X } from 'lucide-react';
import { useSchemaStore } from '../../store/useSchemaStore.js';
import { EmptyInspector } from '../inspector/EmptyInspector.jsx';
import { RelationEditor } from '../inspector/RelationEditor.jsx';
import { TableEditor } from '../inspector/TableEditor.jsx';
import { Callout } from '../ui/index.js';

const TABS = [
  { id: 'properties', label: 'Özellikler', Icon: SlidersHorizontal },
  { id: 'diagnostics', label: 'Doğrulama', Icon: ShieldCheck },
];

/**
 * Sağ Inspector yan paneli (#f9fafb).
 * Seçili tablo/ilişki düzenleyicisi ve doğrulama sekmesini yönetir.
 */
export function InspectorPanel({ activeTab, onChangeTab, onClose, onRequestDeleteTable }) {
  const tables = useSchemaStore((state) => state.tables);
  const relations = useSchemaStore((state) => state.relations);
  const selectedId = useSchemaStore((state) => state.selectedId);
  const selectedType = useSchemaStore((state) => state.selectedType);

  const selectedTable =
    selectedType === 'table' ? tables.find((t) => t.id === selectedId) || null : null;
  const selectedRelation =
    selectedType === 'relation' ? relations.find((r) => r.id === selectedId) || null : null;

  return (
    <aside
      aria-label="Sağ Özellikler ve Doğrulama Paneli"
      className="flex w-80 shrink-0 flex-col border-l border-relata-border-subtle bg-relata-surface-panel"
    >
      <div className="flex items-center justify-between border-b border-relata-border-subtle bg-relata-white px-3 pt-2">
        <div className="flex items-center gap-1" role="tablist" aria-label="Inspector sekmeleri">
          {TABS.map(({ id, label, Icon }) => {
            const isActive = activeTab === id;

            return (
              <button
                key={id}
                type="button"
                role="tab"
                aria-selected={isActive}
                onClick={() => onChangeTab(id)}
                className={[
                  'inline-flex items-center gap-1.5 border-b-2 px-3 py-2 text-xs font-semibold transition-colors',
                  'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-relata-blue',
                  isActive
                    ? 'border-relata-blue text-relata-blue'
                    : 'border-transparent text-relata-text-secondary hover:text-relata-text-primary',
                ].join(' ')}
              >
                <Icon className="h-3.5 w-3.5" aria-hidden="true" />
                <span>{label}</span>
              </button>
            );
          })}
        </div>

        <button
          type="button"
          onClick={onClose}
          title="Paneli gizle"
          aria-label="Inspector panelini gizle"
          className="mb-1 rounded-md p-1 text-relata-text-secondary transition-colors hover:bg-relata-surface-hover hover:text-relata-text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-relata-blue"
        >
          <X className="h-3.5 w-3.5" aria-hidden="true" />
        </button>
      </div>

      <div className="flex-1 space-y-4 overflow-y-auto p-4">
        {activeTab === 'properties' ? (
          selectedTable ? (
            <TableEditor table={selectedTable} onRequestDelete={onRequestDeleteTable} />
          ) : selectedRelation ? (
            <RelationEditor relation={selectedRelation} />
          ) : (
            <EmptyInspector />
          )
        ) : (
          <section className="space-y-2.5" aria-label="Doğrulama bildirimleri">
            <p className="text-xs text-relata-text-secondary">
              Gerçek zamanlı şema doğrulama motoru Faz 3&apos;te bu 4 semantik bildirim seviyesini
              üretecek:
            </p>
            <Callout variant="info" title="Not">
              N:M ilişki seçildiğinde Özellikler panelinden tek tıkla ara tablo oluşturabilirsiniz.
            </Callout>
            <Callout variant="tip" title="İpucu">
              Yabancı anahtar kolonlarına indeks eklemek sorgu performansını artırır.
            </Callout>
            <Callout variant="warning" title="Uyarı">
              Primary Key tanımlanmamış tablolar veri bütünlüğü riski taşır.
            </Callout>
            <Callout variant="danger" title="Kritik">
              Tekrar eden kolon adı veya kopuk FK referansı SQL üretimini bloklar.
            </Callout>
          </section>
        )}
      </div>
    </aside>
  );
}
