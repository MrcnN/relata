import { Check, Copy, FileCode2, List, Play } from 'lucide-react';
import { useEffect, useState } from 'react';
import { mssqlApi } from '../../services/apiClient.js';
import { Badge, Button, Callout, Modal } from '../ui/index.js';

/**
 * SQL Server View ve Stored Procedure tanımlarını, kolonlarını/parametrelerini görüntüleyen
 * ve tek tıkla Sorgu Konsolunda açabilen modal.
 */
export function MssqlObjectModal({ isOpen, onClose, target, connection, onOpenInQuery }) {
  const [details, setDetails] = useState(null);
  const [isLoading, setIsLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState('');
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (!isOpen || !target?.database || !target?.name) return;
    let active = true;
    setIsLoading(true);
    setErrorMessage('');
    setDetails(null);

    mssqlApi
      .getObjectDefinition(
        connection,
        target.database,
        target.schema || 'dbo',
        target.name,
        target.kind || 'view'
      )
      .then((data) => {
        if (active) setDetails(data);
      })
      .catch((err) => {
        if (active) setErrorMessage(err.message || 'Nesne tanımı okunamadı.');
      })
      .finally(() => {
        if (active) setIsLoading(false);
      });

    return () => {
      active = false;
    };
  }, [isOpen, target, connection]);

  const handleCopySql = async () => {
    if (!details?.definition) return;
    try {
      await navigator.clipboard.writeText(details.definition);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      setErrorMessage('Tanım panoya kopyalanamadı.');
    }
  };

  const isProcedure = (target?.kind || details?.kind) === 'procedure';

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title={target ? `${target.database} · ${target.schema || 'dbo'}.${target.name}` : 'Nesne Tanımı'}
      description={
        isProcedure
          ? 'Saklı yordam (Stored Procedure) T-SQL kaynak kodu ve parametreleri'
          : 'Görünüm (View) T-SQL kaynak kodu ve kolon yapısı'
      }
      size="xl"
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            Kapat
          </Button>
          {details?.sampleQuery ? (
            <Button
              variant="primary"
              onClick={() => {
                onClose();
                onOpenInQuery?.(details.sampleQuery);
              }}
            >
              <Play className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{isProcedure ? 'EXEC Şablonunu Çalıştır' : 'Sorgu Konsolunda Aç'}</span>
            </Button>
          ) : null}
        </>
      }
    >
      <div className="space-y-4">
        {isLoading ? (
          <div className="rounded-xl border border-relata-border-subtle bg-relata-surface-panel p-8 text-center text-xs text-relata-text-secondary">
            SQL Server&apos;dan tanım okunuyor...
          </div>
        ) : errorMessage ? (
          <Callout variant="danger" title="Okuma Hatası">
            {errorMessage}
          </Callout>
        ) : details ? (
          <>
            {/* Üst Bilgi & Kopyala */}
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-relata-border-subtle bg-relata-surface-panel px-3.5 py-2.5">
              <div className="flex items-center gap-2">
                <Badge variant={isProcedure ? 'eyebrow' : 'fk'}>
                  {isProcedure ? 'STORED PROCEDURE' : 'VIEW'}
                </Badge>
                <span className="font-mono text-xs font-semibold text-relata-text-primary">
                  {details.fullName}
                </span>
              </div>

              <Button variant="secondary" size="sm" onClick={handleCopySql}>
                {copied ? (
                  <>
                    <Check className="h-3.5 w-3.5 text-callout-tip-border" aria-hidden="true" />
                    <span>Kopyalandı</span>
                  </>
                ) : (
                  <>
                    <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>T-SQL Kopyala</span>
                  </>
                )}
              </Button>
            </div>

            {/* Parametre veya Kolon Listesi */}
            {isProcedure ? (
              <div className="space-y-1.5">
                <h3 className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-relata-text-secondary">
                  <List className="h-3.5 w-3.5 text-relata-blue" aria-hidden="true" />
                  <span>Parametreler ({details.parameters?.length || 0})</span>
                </h3>
                {details.parameters?.length > 0 ? (
                  <div className="flex flex-wrap gap-2">
                    {details.parameters.map((p) => (
                      <div
                        key={p.name}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-relata-border-subtle bg-relata-white px-2.5 py-1 font-mono text-xs"
                      >
                        <span className="font-semibold text-relata-text-primary">{p.name}</span>
                        <span className="text-[11px] text-relata-blue">{p.dataType}</span>
                        {p.isOutput ? <Badge variant="pk">OUT</Badge> : null}
                      </div>
                    ))}
                  </div>
                ) : (
                  <p className="text-xs text-relata-text-secondary">
                    Bu saklı yordam parametre almıyor.
                  </p>
                )}
              </div>
            ) : details.columns?.length > 0 ? (
              <div className="space-y-1.5">
                <h3 className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-relata-text-secondary">
                  <List className="h-3.5 w-3.5 text-relata-blue" aria-hidden="true" />
                  <span>View Kolonları ({details.columns.length})</span>
                </h3>
                <div className="flex flex-wrap gap-2">
                  {details.columns.map((c) => (
                    <div
                      key={c.name}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-relata-border-subtle bg-relata-white px-2.5 py-1 font-mono text-xs"
                    >
                      <span className="font-semibold text-relata-text-primary">{c.name}</span>
                      <span className="text-[11px] text-relata-text-secondary">{c.dataType}</span>
                    </div>
                  ))}
                </div>
              </div>
            ) : null}

            {/* Kaynak T-SQL Tanımı */}
            <div className="space-y-1.5">
              <h3 className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-relata-text-secondary">
                <FileCode2 className="h-3.5 w-3.5 text-relata-navy" aria-hidden="true" />
                <span>T-SQL Tanımı (OBJECT_DEFINITION)</span>
              </h3>
              <div className="max-h-72 overflow-auto rounded-xl border border-relata-dark-grid bg-relata-navy p-4 font-mono text-xs leading-relaxed text-relata-white">
                <pre>{details.definition}</pre>
              </div>
            </div>
          </>
        ) : null}
      </div>
    </Modal>
  );
}
