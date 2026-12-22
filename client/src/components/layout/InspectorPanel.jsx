import { ShieldCheck, SlidersHorizontal, X } from 'lucide-react';
import { Badge, Callout } from '../ui/index.js';

const TABS = [
  { id: 'properties', label: 'Özellikler', Icon: SlidersHorizontal },
  { id: 'diagnostics', label: 'Doğrulama', Icon: ShieldCheck },
];

/**
 * Sağ Inspector yan paneli (#f9fafb). Sekme seçimi anlamsal mavi (#2563eb) ile vurgulanır.
 * @param {object} props
 * @param {'properties'|'diagnostics'} props.activeTab
 * @param {(tabId: 'properties'|'diagnostics') => void} props.onChangeTab
 * @param {() => void} props.onClose
 */
export function InspectorPanel({ activeTab, onChangeTab, onClose }) {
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
          <>
            <section className="rounded-lg border border-relata-border-subtle bg-relata-white p-3.5">
              <h2 className="text-xs font-semibold uppercase tracking-wider text-relata-text-secondary">
                Seçili Öğe
              </h2>
              <p className="mt-1.5 text-sm font-medium text-relata-text-primary">
                Henüz bir tablo veya ilişki seçilmedi
              </p>
              <p className="mt-1 text-xs leading-relaxed text-relata-text-secondary">
                Faz 2 tamamlandığında tuval üzerinden seçtiğiniz tablo, kolon ve FK kurallarını buradan
                düzenleyebileceksiniz.
              </p>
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
              <p className="mt-2 text-xs text-relata-text-secondary">
                Tablo düğümlerinde birincil anahtar, yabancı anahtar ve kolon kısıtları bu renk kodlarıyla
                gösterilir.
              </p>
            </section>
          </>
        ) : (
          <section className="space-y-2.5" aria-label="Örnek doğrulama bildirimleri">
            <p className="text-xs text-relata-text-secondary">
              Gerçek zamanlı şema doğrulama motoru Faz 3&apos;te bu 4 semantik bildirim seviyesini üretecek:
            </p>
            <Callout variant="info" title="Not">
              N:M ilişki seçildiğinde otomatik ara tablo (junction table) önerilir.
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
