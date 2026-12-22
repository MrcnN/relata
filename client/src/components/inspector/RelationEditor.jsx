import { ArrowLeftRight, GitFork, Trash2 } from 'lucide-react';
import { CARDINALITIES, FK_ACTIONS } from '../../store/schemaConstants.js';
import { useSchemaStore } from '../../store/useSchemaStore.js';
import { Button, Callout } from '../ui/index.js';

const SELECT_CLASS =
  'mt-1 w-full rounded-md border border-relata-border-default bg-relata-white px-2.5 py-1.5 font-mono text-xs text-relata-text-primary transition-colors focus:border-relata-blue focus:outline-none focus:ring-2 focus:ring-relata-blue/25';

function resolveEndpointLabel(tables, tableId, columnId) {
  const table = tables.find((t) => t.id === tableId);
  const col = table?.columns.find((c) => c.id === columnId);
  return `${table?.name || 'silinmis'}.${col?.name || 'kolon'}`;
}

/**
 * Seçili ilişki için kardinalite (1:1, 1:N, N:M), ON DELETE / ON UPDATE ve N:M ara tablo oluşturucu.
 * @param {object} props
 * @param {object} props.relation
 */
export function RelationEditor({ relation }) {
  const tables = useSchemaStore((state) => state.tables);
  const updateRelation = useSchemaStore((state) => state.updateRelation);
  const swapRelationDirection = useSchemaStore((state) => state.swapRelationDirection);
  const deleteRelation = useSchemaStore((state) => state.deleteRelation);
  const createJunctionTable = useSchemaStore((state) => state.createJunctionTable);

  const sourceLabel = resolveEndpointLabel(tables, relation.sourceTableId, relation.sourceColumnId);
  const targetLabel = resolveEndpointLabel(tables, relation.targetTableId, relation.targetColumnId);

  return (
    <div className="space-y-4">
      <section className="space-y-2.5 rounded-lg border border-relata-border-subtle bg-relata-white p-3.5">
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-[11px] font-semibold uppercase tracking-wider text-relata-text-secondary">
            İlişki Bağlantısı
          </h2>
          <button
            type="button"
            onClick={() => swapRelationDirection(relation.id)}
            title="FK ve hedef PK yönünü ters çevir"
            className="inline-flex items-center gap-1 rounded-md border border-relata-border-default bg-relata-white px-2 py-1 text-[11px] font-medium text-relata-text-body hover:bg-relata-surface-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-relata-blue"
          >
            <ArrowLeftRight className="h-3 w-3 text-relata-blue" aria-hidden="true" />
            <span>Yön Değiştir</span>
          </button>
        </div>

        <div className="space-y-1.5 rounded-md border border-relata-border-subtle bg-relata-surface-panel p-2.5 font-mono text-xs">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[10px] font-semibold uppercase text-relata-blue">FK (Kaynak)</span>
            <span className="truncate font-semibold text-relata-text-primary">{sourceLabel}</span>
          </div>
          <div className="flex items-center justify-between gap-2">
            <span className="text-[10px] font-semibold uppercase text-relata-text-secondary">
              Hedef (PK)
            </span>
            <span className="truncate font-semibold text-relata-text-primary">{targetLabel}</span>
          </div>
        </div>
      </section>

      <section className="space-y-3 rounded-lg border border-relata-border-subtle bg-relata-white p-3.5">
        <div>
          <span className="block text-[11px] font-semibold uppercase tracking-wider text-relata-text-secondary">
            Kardinalite
          </span>
          <div className="mt-1.5 grid grid-cols-3 gap-1.5 rounded-lg border border-relata-border-subtle bg-relata-surface-panel p-1">
            {CARDINALITIES.map((card) => {
              const isActive = relation.cardinality === card;
              return (
                <button
                  key={card}
                  type="button"
                  onClick={() => updateRelation(relation.id, { cardinality: card })}
                  aria-pressed={isActive}
                  className={[
                    'rounded-md py-1.5 font-mono text-xs font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-relata-blue',
                    isActive
                      ? 'bg-relata-blue text-relata-white shadow-sm'
                      : 'text-relata-text-secondary hover:text-relata-text-primary',
                  ].join(' ')}
                >
                  {card}
                </button>
              );
            })}
          </div>
        </div>

        {relation.cardinality === 'N:M' ? (
          <Callout
            variant="info"
            title="N:M Çoktan-Çoğa İlişki"
            action={
              <Button
                variant="primary"
                size="sm"
                fullWidth
                onClick={() => createJunctionTable(relation.id)}
              >
                <GitFork className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Tek Tıkla Ara Tablo Oluştur</span>
              </Button>
            }
          >
            SQL veritabanlarında N:M bağlantılar iki adet 1:N FK içeren ara tablo (junction table) ile
            temsil edilir.
          </Callout>
        ) : null}

        <div className="grid grid-cols-2 gap-2.5">
          <div>
            <label
              htmlFor="relation-on-delete"
              className="block text-[10px] font-semibold uppercase tracking-wider text-relata-text-secondary"
            >
              ON DELETE
            </label>
            <select
              id="relation-on-delete"
              value={relation.onDelete || 'NO ACTION'}
              onChange={(event) => updateRelation(relation.id, { onDelete: event.target.value })}
              className={SELECT_CLASS}
            >
              {FK_ACTIONS.map((action) => (
                <option key={action} value={action}>
                  {action}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label
              htmlFor="relation-on-update"
              className="block text-[10px] font-semibold uppercase tracking-wider text-relata-text-secondary"
            >
              ON UPDATE
            </label>
            <select
              id="relation-on-update"
              value={relation.onUpdate || 'NO ACTION'}
              onChange={(event) => updateRelation(relation.id, { onUpdate: event.target.value })}
              className={SELECT_CLASS}
            >
              {FK_ACTIONS.map((action) => (
                <option key={action} value={action}>
                  {action}
                </option>
              ))}
            </select>
          </div>
        </div>
      </section>

      <section className="rounded-lg border border-callout-danger-border/30 bg-relata-white p-3.5">
        <h3 className="text-[11px] font-semibold uppercase tracking-wider text-callout-danger-text">
          Tehlikeli İşlem
        </h3>
        <Button
          variant="danger"
          size="sm"
          fullWidth
          className="mt-2"
          onClick={() => deleteRelation(relation.id)}
        >
          <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
          <span>İlişkiyi Sil</span>
        </Button>
      </section>
    </div>
  );
}
