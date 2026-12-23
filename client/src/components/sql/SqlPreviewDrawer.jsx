import { Check, Copy, Download, ShieldAlert } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { validateSchema } from '../../engine/schemaValidator.js';
import { generateSql } from '../../engine/sqlGenerator.js';
import { tokenizeSql } from '../../engine/sqlTokenizer.js';
import { useSchemaStore } from '../../store/useSchemaStore.js';
import { Button, Callout, Drawer } from '../ui/index.js';

const TOKEN_CLASSES = {
  keyword: 'text-relata-eyebrow font-semibold',
  datatype: 'text-callout-info-bg font-medium',
  identifier: 'text-relata-white font-medium',
  string: 'text-callout-tip-bg',
  number: 'text-callout-warning-bg',
  comment: 'text-relata-white/55 italic',
  punctuation: 'text-relata-white/75',
  plain: 'text-relata-white/85',
};

/**
 * Diyalekt sekmeli, syntax renklendirmeli, kopyala/indir özellikli canlı SQL önizleme çekmecesi.
 * Salt-okunur paylaşım görünümünden overrideProps verilerek de kullanılabilir.
 */
export function SqlPreviewDrawer({
  isOpen,
  onClose,
  onOpenDiagnostics,
  overrideTables,
  overrideRelations,
  overrideDialect,
  onOverrideDialectChange,
}) {
  const [copied, setCopied] = useState(false);
  const [copyError, setCopyError] = useState('');

  const storeTables = useSchemaStore((state) => state.tables);
  const storeRelations = useSchemaStore((state) => state.relations);
  const storeDialect = useSchemaStore((state) => state.dialect);
  const setStoreDialect = useSchemaStore((state) => state.setDialect);

  const tables = overrideTables ?? storeTables;
  const relations = overrideRelations ?? storeRelations;
  const dialect = overrideDialect ?? storeDialect;
  const setDialect = onOverrideDialectChange ?? setStoreDialect;

  const validation = useMemo(() => validateSchema(tables, relations), [tables, relations]);
  const sqlText = useMemo(
    () => generateSql(tables, relations, dialect),
    [tables, relations, dialect]
  );
  const tokens = useMemo(() => tokenizeSql(sqlText), [sqlText]);

  const isExportBlocked = validation.hasBlockingErrors || tables.length === 0;
  const blockingIssues = validation.diagnostics.filter((d) => d.level === 'danger');

  useEffect(() => {
    if (!copied) return undefined;
    const timer = window.setTimeout(() => setCopied(false), 2000);
    return () => window.clearTimeout(timer);
  }, [copied]);

  const handleCopy = async () => {
    if (isExportBlocked) return;
    setCopyError('');
    try {
      await navigator.clipboard.writeText(sqlText);
      setCopied(true);
    } catch (error) {
      console.warn('Panoya kopyalama başarısız:', error);
      setCopyError('Panoya erişilemedi. Tarayıcı izinlerini kontrol edin.');
    }
  };

  const handleDownload = () => {
    if (isExportBlocked) return;
    const blob = new Blob([sqlText], { type: 'application/sql;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `relata-schema-${dialect}.sql`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
  };

  return (
    <Drawer
      isOpen={isOpen}
      onClose={onClose}
      eyebrow="Canlı SQL Çıktısı"
      title="SQL DDL Önizleme"
      headerTone="navy"
      width="xl"
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            Kapat
          </Button>
          <Button
            variant="secondary"
            disabled={isExportBlocked}
            onClick={handleCopy}
            title={
              validation.hasBlockingErrors
                ? 'Kritik şema hataları çözülmeden kopyalanamaz'
                : 'SQL kodunu panoya kopyala'
            }
          >
            {copied ? (
              <>
                <Check className="h-4 w-4 text-callout-tip-border" aria-hidden="true" />
                <span>Kopyalandı</span>
              </>
            ) : (
              <>
                <Copy className="h-4 w-4" aria-hidden="true" />
                <span>Kopyala</span>
              </>
            )}
          </Button>
          <Button
            variant="primary"
            disabled={isExportBlocked}
            onClick={handleDownload}
            title={
              validation.hasBlockingErrors
                ? 'Kritik şema hataları çözülmeden indirilemez'
                : '.sql dosyası olarak indir'
            }
          >
            <Download className="h-4 w-4" aria-hidden="true" />
            <span>.sql İndir</span>
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="inline-flex rounded-lg border border-relata-border-subtle bg-relata-surface-panel p-1">
            {[
              { id: 'tsql', label: 'T-SQL (SQL Server)' },
              { id: 'postgres', label: 'PostgreSQL' },
              { id: 'mysql', label: 'MySQL' },
            ].map((item) => {
              const isSelected = dialect === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setDialect(item.id)}
                  className={[
                    'rounded-md px-3 py-1.5 text-xs font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-relata-blue',
                    isSelected
                      ? 'bg-relata-blue text-relata-white shadow-sm'
                      : 'text-relata-text-secondary hover:text-relata-text-primary',
                  ].join(' ')}
                >
                  {item.label}
                </button>
              );
            })}
          </div>

          <span className="font-mono text-xs text-relata-text-secondary">
            {tables.length} tablo · {relations.length} ilişki
          </span>
        </div>

        {validation.hasBlockingErrors ? (
          <Callout
            variant="danger"
            title={`SQL Dışa Aktarma Bloklandı (${blockingIssues.length} Kritik Hata)`}
            action={
              onOpenDiagnostics ? (
                <Button
                  variant="danger"
                  size="sm"
                  onClick={() => {
                    onClose();
                    onOpenDiagnostics();
                  }}
                >
                  <ShieldAlert className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Doğrulama Paneline Git</span>
                </Button>
              ) : null
            }
          >
            <ul className="mt-1 list-disc space-y-0.5 pl-4">
              {blockingIssues.map((issue) => (
                <li key={issue.id}>{issue.message}</li>
              ))}
            </ul>
          </Callout>
        ) : validation.summary.warning > 0 ? (
          <Callout variant="warning" title={`${validation.summary.warning} Uyarı Mevcut`}>
            SQL üretildi ancak doğrulanması önerilen uyarılar var. Detaylar için Doğrulama sekmesini
            inceleyebilirsiniz.
          </Callout>
        ) : null}

        {copyError ? (
          <Callout variant="danger" title="Kopyalama Hatası">
            {copyError}
          </Callout>
        ) : null}

        <pre className="max-h-[60vh] overflow-auto rounded-xl border border-relata-dark-grid bg-relata-navy p-4 font-mono text-xs leading-relaxed">
          <code>
            {tokens.map((token, index) => (
              <span key={index} className={TOKEN_CLASSES[token.type] || TOKEN_CLASSES.plain}>
                {token.value}
              </span>
            ))}
          </code>
        </pre>
      </div>
    </Drawer>
  );
}
