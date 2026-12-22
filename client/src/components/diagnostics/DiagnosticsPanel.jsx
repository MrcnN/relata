import { useReactFlow } from '@xyflow/react';
import { GitFork, KeyRound, LocateFixed, Plus } from 'lucide-react';
import { useMemo, useState } from 'react';
import { validateSchema } from '../../engine/schemaValidator.js';
import { useSchemaStore } from '../../store/useSchemaStore.js';
import { Badge, Button, Callout } from '../ui/index.js';

const FILTER_OPTIONS = [
  { id: 'all', label: 'Tümü' },
  { id: 'danger', label: 'Kritik' },
  { id: 'warning', label: 'Uyarı' },
  { id: 'tip', label: 'İpucu' },
];

/**
 * 4 semantik Callout stiliyle gerçek zamanlı şema doğrulama paneli.
 * Hataya tıklayınca ilgili tabloya tuvalde odaklanır (zoom-to-node).
 */
export function DiagnosticsPanel() {
  const [filter, setFilter] = useState('all');
  const { fitView } = useReactFlow();

  const tables = useSchemaStore((state) => state.tables);
  const relations = useSchemaStore((state) => state.relations);
  const setSelected = useSchemaStore((state) => state.setSelected);
  const updateColumn = useSchemaStore((state) => state.updateColumn);
  const addColumn = useSchemaStore((state) => state.addColumn);
  const createJunctionTable = useSchemaStore((state) => state.createJunctionTable);

  const { diagnostics, summary } = useMemo(
    () => validateSchema(tables, relations),
    [tables, relations]
  );

  const visibleItems =
    filter === 'all' ? diagnostics : diagnostics.filter((item) => item.level === filter);

  const focusNode = (item) => {
    if (item.tableId) {
      setSelected(item.tableId, 'table');
      fitView({
        nodes: [{ id: item.tableId }],
        duration: 320,
        padding: 0.45,
        maxZoom: 1.25,
      });
    } else if (item.relationId) {
      setSelected(item.relationId, 'relation');
    }
  };

  return (
    <div className="space-y-3">
      {/* Özet rozetleri */}
      <div className="flex flex-wrap items-center gap-1.5 rounded-lg border border-relata-border-subtle bg-relata-white p-2.5">
        <Badge variant="danger">Kritik: {summary.danger}</Badge>
        <Badge variant="warning">Uyarı: {summary.warning}</Badge>
        <Badge variant="tip">İpucu: {summary.tip}</Badge>
        <Badge variant="info">Not: {summary.info}</Badge>
      </div>

      {/* Filtre sekmeleri */}
      <div className="grid grid-cols-4 gap-1 rounded-lg border border-relata-border-subtle bg-relata-white p-1">
        {FILTER_OPTIONS.map((opt) => {
          const isActive = filter === opt.id;
          return (
            <button
              key={opt.id}
              type="button"
              onClick={() => setFilter(opt.id)}
              className={[
                'rounded-md py-1 text-[11px] font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-relata-blue',
                isActive
                  ? 'bg-relata-blue text-relata-white'
                  : 'text-relata-text-secondary hover:text-relata-text-primary',
              ].join(' ')}
            >
              {opt.label}
            </button>
          );
        })}
      </div>

      {/* Bildirim listesi */}
      <div className="space-y-2.5">
        {visibleItems.length === 0 ? (
          <Callout variant="tip" title="Temiz">
            Seçili filtre seviyesinde sorun bulunamadı.
          </Callout>
        ) : (
          visibleItems.map((item) => {
            const hasFocusTarget = Boolean(item.tableId || item.relationId);

            return (
              <div
                key={item.id}
                onClick={hasFocusTarget ? () => focusNode(item) : undefined}
                className={
                  hasFocusTarget
                    ? 'cursor-pointer rounded-lg transition-transform hover:translate-x-0.5'
                    : undefined
                }
              >
                <Callout
                  variant={item.level}
                  title={item.title}
                  action={
                    hasFocusTarget || item.actionType ? (
                      <div
                        className="flex flex-wrap items-center gap-1.5"
                        onClick={(event) => event.stopPropagation()}
                      >
                        {item.tableId ? (
                          <Button
                            variant="secondary"
                            size="sm"
                            onClick={() => focusNode(item)}
                          >
                            <LocateFixed className="h-3 w-3 text-relata-blue" aria-hidden="true" />
                            <span>Tabloya Odaklan</span>
                          </Button>
                        ) : null}

                        {item.actionType === 'add_index' && item.tableId && item.columnId ? (
                          <Button
                            variant="secondary"
                            size="sm"
                            onClick={() =>
                              updateColumn(item.tableId, item.columnId, { isIndexed: true })
                            }
                          >
                            <KeyRound className="h-3 w-3 text-callout-tip-border" aria-hidden="true" />
                            <span>İndeks Ekle</span>
                          </Button>
                        ) : null}

                        {item.actionType === 'add_created_at' && item.tableId ? (
                          <Button
                            variant="secondary"
                            size="sm"
                            onClick={() =>
                              addColumn(item.tableId, {
                                name: 'created_at',
                                type: 'TIMESTAMP',
                                typeParam: '',
                                isNotNull: true,
                                defaultValue: 'NOW()',
                              })
                            }
                          >
                            <Plus className="h-3 w-3 text-callout-tip-border" aria-hidden="true" />
                            <span>created_at Ekle</span>
                          </Button>
                        ) : null}

                        {item.actionType === 'create_junction' && item.relationId ? (
                          <Button
                            variant="primary"
                            size="sm"
                            onClick={() => createJunctionTable(item.relationId)}
                          >
                            <GitFork className="h-3 w-3" aria-hidden="true" />
                            <span>Ara Tablo Oluştur</span>
                          </Button>
                        ) : null}
                      </div>
                    ) : null
                  }
                >
                  {item.message}
                </Callout>
              </div>
            );
          })
        )}
      </div>
    </div>
  );
}
