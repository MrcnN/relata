import { useReactFlow } from '@xyflow/react';
import { ArrowDownToLine, GitCompareArrows, RefreshCw, Upload } from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { mssqlApi } from '../../services/apiClient.js';
import { autoLayoutTables } from '../../store/autoLayout.js';
import { useSchemaStore } from '../../store/useSchemaStore.js';
import { Button, Callout, Modal } from '../ui/index.js';

const SYSTEM_DB_NAMES = new Set(['master', 'tempdb', 'model', 'msdb']);

function getStatusConfig(status) {
  if (status === 'create_in_db') {
    return {
      label: "SQL Server'da Yok",
      badgeClass: 'border-relata-red/40 bg-callout-danger-bg text-callout-danger-text',
    };
  }
  if (status === 'modified') {
    return {
      label: 'Değişiklik / Fark',
      badgeClass: 'border-callout-warning-border/40 bg-callout-warning-bg text-callout-warning-text',
    };
  }
  if (status === 'only_in_db') {
    return {
      label: "Sadece SQL Server'da",
      badgeClass: 'border-relata-blue/40 bg-callout-info-bg text-callout-info-text',
    };
  }
  return {
    label: 'Eşit',
    badgeClass: 'border-callout-tip-border/40 bg-callout-tip-bg text-callout-tip-text',
  };
}

/**
 * Tuvaldeki Relata şeması ile seçili SQL Server veritabanı arasındaki farkları (Diff) gösteren modal.
 */
export function MssqlDiffModal({
  isOpen,
  onClose,
  connection,
  selectedDatabase,
  onSchemaSynchronized,
}) {
  const { fitView } = useReactFlow();
  const [diffData, setDiffData] = useState(null);
  const [isLoading, setIsLoading] = useState(false);
  const [isMutating, setIsMutating] = useState(false);
  const [errorMessage, setErrorMessage] = useState('');
  const [actionMessage, setActionMessage] = useState('');

  const canvasTables = useSchemaStore((state) => state.tables);
  const canvasRelations = useSchemaStore((state) => state.relations);
  const importSchema = useSchemaStore((state) => state.importSchema);

  const loadDiff = useCallback(async () => {
    if (!selectedDatabase) return;
    setIsLoading(true);
    setErrorMessage('');
    try {
      const data = await mssqlApi.diffSchema(
        connection,
        selectedDatabase,
        canvasTables,
        canvasRelations
      );
      setDiffData(data);
    } catch (error) {
      setErrorMessage(error.message || 'Şema karşılaştırması alınamadı.');
    } finally {
      setIsLoading(false);
    }
  }, [connection, selectedDatabase, canvasTables, canvasRelations]);

  useEffect(() => {
    if (isOpen && selectedDatabase) {
      setActionMessage('');
      loadDiff();
    }
  }, [isOpen, selectedDatabase, loadDiff]);

  const handleMergeMissingToCanvas = async () => {
    if (!diffData?.tables) return;
    const missingNames = diffData.tables
      .filter((t) => t.status === 'only_in_db')
      .map((t) => t.fullName);
    if (missingNames.length === 0) return;

    setIsMutating(true);
    setErrorMessage('');
    setActionMessage('');
    try {
      const imported = await mssqlApi.introspect(connection, selectedDatabase, missingNames);
      const laidOut = autoLayoutTables(imported.tables || [], imported.relations || []);
      importSchema({
        tables: laidOut,
        relations: imported.relations || [],
        dialect: 'tsql',
        mode: 'merge',
      });
      setActionMessage(`${missingNames.length} tablo tuvale eklendi.`);
      window.requestAnimationFrame(() => {
        fitView({ duration: 300, padding: 0.2 });
      });
    } catch (error) {
      setErrorMessage(error.message || 'Eksik tablolar tuvale aktarılamadı.');
    } finally {
      setIsMutating(false);
    }
  };

  const handleApplyCanvasToDb = async () => {
    if (!selectedDatabase || canvasTables.length === 0) return;
    setIsMutating(true);
    setErrorMessage('');
    setActionMessage('');
    try {
      const res = await mssqlApi.applySchema(
        connection,
        selectedDatabase,
        canvasTables,
        canvasRelations
      );
      setActionMessage(
        `SQL Server güncellendi (${res.createdTables?.length || 0} yeni tablo, ${
          res.addedColumns?.length || 0
        } kolon, ${res.addedConstraints?.length || 0} FK).`
      );
      if (onSchemaSynchronized) onSchemaSynchronized();
      await loadDiff();
    } catch (error) {
      setErrorMessage(error.message || 'Değişiklikler SQL Server üzerine uygulanamadı.');
    } finally {
      setIsMutating(false);
    }
  };

  const summary = diffData?.summary;
  const isSystemDb = SYSTEM_DB_NAMES.has(String(selectedDatabase || '').toLowerCase());
  const canApplyToDb =
    !isSystemDb &&
    summary &&
    summary.newTablesCount + summary.newColumnsCount + summary.missingFksCount > 0;
  const canMergeToCanvas = summary && summary.onlyInDbTablesCount > 0;

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title={`Şema Karşılaştırma (Diff) · ${selectedDatabase || ''}`}
      description="Tuvaldeki diyagram tasarımı ile seçili SQL Server veritabanının gerçek yapısını karşılaştırın."
      size="xl"
      footer={
        <div className="flex w-full flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2">
            {canMergeToCanvas ? (
              <Button
                variant="secondary"
                size="sm"
                disabled={isMutating || isLoading}
                onClick={handleMergeMissingToCanvas}
              >
                <ArrowDownToLine className="h-3.5 w-3.5 text-relata-blue" aria-hidden="true" />
                <span>Sadece SQL&apos;dekileri Tuvale Al ({summary.onlyInDbTablesCount})</span>
              </Button>
            ) : null}

            {canApplyToDb ? (
              <Button
                variant="primary"
                size="sm"
                disabled={isMutating || isLoading}
                onClick={handleApplyCanvasToDb}
              >
                <Upload className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Eksikleri SQL Server&apos;a Uygula</span>
              </Button>
            ) : null}
          </div>

          <Button variant="secondary" onClick={onClose}>
            Kapat
          </Button>
        </div>
      }
    >
      <div className="space-y-4">
        {/* Üst Yenileme & Durum */}
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 text-xs text-relata-text-secondary">
            <GitCompareArrows className="h-4 w-4 text-relata-blue" aria-hidden="true" />
            <span>
              Tuvalde <strong>{canvasTables.length}</strong> tablo · SQL Server&apos;da karşılaştırıldı
            </span>
          </div>
          <Button variant="secondary" size="sm" onClick={loadDiff} disabled={isLoading || isMutating}>
            <RefreshCw className={`h-3.5 w-3.5 ${isLoading ? 'animate-spin' : ''}`} aria-hidden="true" />
            <span>Yeniden Karşılaştır</span>
          </Button>
        </div>

        {errorMessage ? (
          <Callout variant="danger" title="Karşılaştırma Hatası">
            {errorMessage}
          </Callout>
        ) : null}

        {actionMessage ? (
          <Callout variant="tip" title="Senkronizasyon Tamamlandı">
            {actionMessage}
          </Callout>
        ) : null}

        {isLoading && !diffData ? (
          <div className="rounded-xl border border-relata-border-subtle bg-relata-surface-panel p-8 text-center text-xs text-relata-text-secondary">
            Tablolar, kolonlar ve kısıtlar karşılaştırılıyor...
          </div>
        ) : summary ? (
          <>
            {/* Özet Sayılar */}
            <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
              <div className="rounded-xl border border-relata-border-subtle bg-relata-surface-panel p-3">
                <p className="text-[11px] font-medium text-relata-text-secondary">
                  SQL&apos;e Eklenecek Tablo
                </p>
                <p className="mt-1 font-mono text-lg font-bold text-relata-red">
                  {summary.newTablesCount}
                </p>
              </div>
              <div className="rounded-xl border border-relata-border-subtle bg-relata-surface-panel p-3">
                <p className="text-[11px] font-medium text-relata-text-secondary">
                  Yeni Kolon / FK
                </p>
                <p className="mt-1 font-mono text-lg font-bold text-relata-blue">
                  {summary.newColumnsCount + summary.missingFksCount}
                </p>
              </div>
              <div className="rounded-xl border border-relata-border-subtle bg-relata-surface-panel p-3">
                <p className="text-[11px] font-medium text-relata-text-secondary">
                  Tip / Null Farkı
                </p>
                <p className="mt-1 font-mono text-lg font-bold text-callout-warning-text">
                  {summary.mismatchesCount}
                </p>
              </div>
              <div className="rounded-xl border border-relata-border-subtle bg-relata-surface-panel p-3">
                <p className="text-[11px] font-medium text-relata-text-secondary">
                  Sadece SQL Server&apos;da
                </p>
                <p className="mt-1 font-mono text-lg font-bold text-relata-text-primary">
                  {summary.onlyInDbTablesCount}
                </p>
              </div>
            </div>

            {summary.isInSync ? (
              <Callout variant="tip" title="Şemalar Tamamen Eşit">
                Tuvaldeki şema ile &quot;{selectedDatabase}&quot; veritabanı arasında hiçbir yapısal
                fark bulunmadı.
              </Callout>
            ) : null}

            {/* Tablo Bazlı Diff Listesi */}
            <div className="max-h-[45vh] space-y-2.5 overflow-y-auto pr-1">
              {diffData.tables.map((item) => {
                const cfg = getStatusConfig(item.status);
                const hasDetails =
                  item.addedColumnsInCanvas?.length > 0 ||
                  item.columnMismatches?.length > 0 ||
                  item.missingFksInDb?.length > 0 ||
                  item.onlyInDbColumns?.length > 0;

                return (
                  <div
                    key={item.key}
                    className="rounded-xl border border-relata-border-subtle bg-relata-white p-3.5"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <span className="font-mono text-xs font-bold text-relata-text-primary">
                          {item.fullName}
                        </span>
                        <span className="font-mono text-[11px] text-relata-text-secondary">
                          Tuval: {item.canvasColumnCount} · SQL: {item.dbColumnCount}
                        </span>
                      </div>
                      <span
                        className={`rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${cfg.badgeClass}`}
                      >
                        {cfg.label}
                      </span>
                    </div>

                    {hasDetails ? (
                      <div className="mt-2.5 space-y-1 border-t border-relata-border-subtle pt-2.5 font-mono text-[11px]">
                        {item.addedColumnsInCanvas?.map((c) => (
                          <p key={`add-${c.name}`} className="text-relata-blue">
                            + Yeni kolon (SQL&apos;e eklenecek): <strong>{c.name}</strong> ({c.typeSql})
                          </p>
                        ))}
                        {item.missingFksInDb?.map((fk, idx) => (
                          <p key={`fk-${idx}`} className="text-relata-blue">
                            + Yeni FK: <strong>{fk.columnName}</strong> → {fk.targetTable}.{fk.targetColumn}
                          </p>
                        ))}
                        {item.columnMismatches?.map((m) => (
                          <p key={`mis-${m.name}`} className="text-callout-warning-text">
                            ~ Farklılık <strong>{m.name}</strong>: {m.details.join(' · ')}
                          </p>
                        ))}
                        {item.onlyInDbColumns?.map((c) => (
                          <p key={`db-${c.name}`} className="text-relata-text-secondary">
                            • Sadece SQL Server&apos;da mevcut: <strong>{c.name}</strong> ({c.typeSql})
                          </p>
                        ))}
                      </div>
                    ) : null}
                  </div>
                );
              })}
            </div>
          </>
        ) : null}
      </div>
    </Modal>
  );
}
