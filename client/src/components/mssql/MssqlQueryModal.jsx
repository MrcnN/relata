import { Check, Copy, Play, Terminal } from 'lucide-react';
import { useEffect, useState } from 'react';
import { generateSql } from '../../engine/sqlGenerator.js';
import { mssqlApi } from '../../services/apiClient.js';
import { useSchemaStore } from '../../store/useSchemaStore.js';
import { Button, Callout, Modal } from '../ui/index.js';
import { formatSqlCellValue } from './mssqlFormatters.jsx';

const DEFAULT_QUERY = `-- Seçili SQL Server veritabanında sorgu çalıştırın (Ctrl+Enter)
SELECT TOP 20
  s.name AS sema,
  t.name AS tablo_adi,
  t.create_date AS olusturma_tarihi
FROM sys.tables t
INNER JOIN sys.schemas s ON s.schema_id = t.schema_id
WHERE t.is_ms_shipped = 0
ORDER BY t.name ASC;`;

function rowsToCsv(columns, rows) {
  const escapeCsv = (val) => {
    if (val === null || val === undefined) return '';
    const str = typeof val === 'object' ? JSON.stringify(val) : String(val);
    if (/[",\n\r]/.test(str)) return `"${str.replace(/"/g, '""')}"`;
    return str;
  };
  const header = columns.map(escapeCsv).join(',');
  const lines = rows.map((row) => columns.map((col) => escapeCsv(row[col])).join(','));
  return [header, ...lines].join('\n');
}

/**
 * Doğrudan seçili SQL Server veritabanına karşı T-SQL (SELECT / DML / DDL) çalıştıran konsol modalı.
 */
export function MssqlQueryModal({
  isOpen,
  onClose,
  connection,
  selectedDatabase,
  onChangeDatabase,
  initialSqlText = '',
  onQueryExecuted,
}) {
  const [databases, setDatabases] = useState([]);
  const [sqlText, setSqlText] = useState(DEFAULT_QUERY);
  const [isRunning, setIsRunning] = useState(false);
  const [result, setResult] = useState(null);
  const [errorMessage, setErrorMessage] = useState('');
  const [copiedSetKey, setCopiedSetKey] = useState('');

  const canvasTables = useSchemaStore((state) => state.tables);
  const canvasRelations = useSchemaStore((state) => state.relations);

  useEffect(() => {
    if (isOpen && initialSqlText) {
      setSqlText(initialSqlText);
      setResult(null);
      setErrorMessage('');
    }
  }, [isOpen, initialSqlText]);

  useEffect(() => {
    if (!isOpen) return;
    let active = true;
    mssqlApi
      .listDatabases(connection)
      .then((data) => {
        if (!active) return;
        const list = data.databases || [];
        setDatabases(list);
        if (!selectedDatabase && list.length > 0 && onChangeDatabase) {
          const userDb = list.find((d) => !d.isSystem) || list[0];
          onChangeDatabase(userDb.name);
        }
      })
      .catch(() => {
        if (active) setDatabases([]);
      });
    return () => {
      active = false;
    };
  }, [isOpen, connection, selectedDatabase, onChangeDatabase]);

  const handleRunQuery = async () => {
    if (!selectedDatabase || !sqlText.trim()) return;
    setIsRunning(true);
    setErrorMessage('');
    setResult(null);

    try {
      const data = await mssqlApi.executeQuery(connection, selectedDatabase, sqlText, 200);
      setResult(data);
      if (onQueryExecuted) {
        onQueryExecuted();
      }
    } catch (error) {
      setErrorMessage(error.message || 'SQL sorgusu çalıştırılamadı.');
    } finally {
      setIsRunning(false);
    }
  };

  const handleEditorKeyDown = (event) => {
    if ((event.ctrlKey || event.metaKey) && event.key === 'Enter') {
      event.preventDefault();
      handleRunQuery();
    }
  };

  const handleCopyCsv = async (key, columns, rows) => {
    try {
      await navigator.clipboard.writeText(rowsToCsv(columns, rows));
      setCopiedSetKey(key);
      window.setTimeout(() => setCopiedSetKey(''), 1800);
    } catch {
      setErrorMessage('Sonuç CSV olarak panoya kopyalanamadı.');
    }
  };

  const handleInsertCanvasSql = () => {
    const ddl = generateSql(canvasTables, canvasRelations, 'tsql');
    setSqlText(ddl);
    setResult(null);
    setErrorMessage('');
  };

  const totalAffected =
    result?.batches?.reduce((sum, b) => sum + (Number(b.rowsAffected) || 0), 0) || 0;
  const totalResultSets =
    result?.batches?.reduce((sum, b) => sum + (b.resultSets?.length || 0), 0) || 0;

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title="SQL Server Sorgu Konsolu"
      description="Bağlı Microsoft SQL Server veritabanında canlı T-SQL (SELECT, INSERT, UPDATE, DDL) çalıştırın."
      size="xl"
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            Kapat
          </Button>
          <Button
            variant="primary"
            onClick={handleRunQuery}
            disabled={isRunning || !selectedDatabase || !sqlText.trim()}
          >
            <Play className="h-3.5 w-3.5" aria-hidden="true" />
            <span>{isRunning ? 'Çalıştırılıyor...' : 'Sorguyu Çalıştır (Ctrl+Enter)'}</span>
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        {/* Veritabanı Seçimi ve Hazır Şablonlar */}
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-relata-border-subtle bg-relata-surface-panel p-3">
          <div className="flex items-center gap-2">
            <Terminal className="h-4 w-4 text-relata-blue" aria-hidden="true" />
            <label
              htmlFor="query-db-select"
              className="text-xs font-semibold text-relata-text-primary"
            >
              Hedef DB:
            </label>
            <select
              id="query-db-select"
              value={selectedDatabase}
              onChange={(e) => onChangeDatabase?.(e.target.value)}
              className="rounded-md border border-relata-border-default bg-relata-white px-2.5 py-1 font-mono text-xs font-semibold text-relata-text-primary focus:border-relata-blue focus:outline-none focus:ring-2 focus:ring-relata-blue/25"
            >
              {databases.length === 0 ? (
                <option value={selectedDatabase || ''}>
                  {selectedDatabase || 'Veritabanı seçin'}
                </option>
              ) : (
                databases.map((db) => (
                  <option key={db.name} value={db.name}>
                    {db.name}
                  </option>
                ))
              )}
            </select>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={() => setSqlText(DEFAULT_QUERY)}
              className="rounded border border-relata-border-default bg-relata-white px-2 py-1 text-[11px] font-medium text-relata-text-primary hover:border-relata-blue hover:text-relata-blue"
            >
              Tablo Listesi
            </button>
            <button
              type="button"
              onClick={() =>
                setSqlText('SELECT @@VERSION AS sql_surumu, DB_NAME() AS aktif_veritabani;')
              }
              className="rounded border border-relata-border-default bg-relata-white px-2 py-1 text-[11px] font-medium text-relata-text-primary hover:border-relata-blue hover:text-relata-blue"
            >
              Sunucu Bilgisi
            </button>
            {canvasTables.length > 0 ? (
              <button
                type="button"
                onClick={handleInsertCanvasSql}
                className="rounded border border-relata-border-default bg-relata-white px-2 py-1 text-[11px] font-medium text-relata-blue hover:border-relata-blue hover:bg-callout-info-bg"
              >
                Tuval T-SQL Kodunu Yükle
              </button>
            ) : null}
          </div>
        </div>

        {/* Koyu Lacivert T-SQL Kod Editörü */}
        <div>
          <textarea
            aria-label="T-SQL sorgu editörü"
            value={sqlText}
            onChange={(e) => setSqlText(e.target.value)}
            onKeyDown={handleEditorKeyDown}
            rows={7}
            spellCheck={false}
            placeholder="SELECT * FROM dbo.TabloAdi;"
            className="w-full rounded-xl border border-relata-dark-grid bg-relata-navy p-3.5 font-mono text-xs leading-relaxed text-relata-white placeholder:text-relata-white/40 focus:border-relata-blue focus:outline-none focus:ring-2 focus:ring-relata-blue/40"
          />
        </div>

        {errorMessage ? (
          <Callout variant="danger" title="Sorgu Hatası">
            {errorMessage}
          </Callout>
        ) : null}

        {result ? (
          <div className="space-y-3">
            <Callout variant="tip" title={`Sorgu Tamamlandı (${result.durationMs} ms)`}>
              Veritabanı: <span className="font-mono font-semibold">{result.database}</span> · Sonuç
              kümesi: <strong>{totalResultSets}</strong> · Etkilenen satır:{' '}
              <strong>{totalAffected}</strong>
            </Callout>

            {result.batches.map((batch) =>
              batch.resultSets.map((set, setIdx) => {
                const setKey = `${batch.batchIndex}-${setIdx}`;
                return (
                  <div
                    key={setKey}
                    className="overflow-hidden rounded-xl border border-relata-border-subtle bg-relata-white"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2 border-b border-relata-border-subtle bg-relata-surface-panel px-3 py-2 text-xs">
                      <span className="font-mono font-semibold text-relata-text-primary">
                        Blok #{batch.batchIndex} · {set.rows.length} satır
                        {set.truncated ? ` (toplam ${set.totalRows} kayıttan ilk 200)` : ''}
                      </span>

                      {set.columns.length > 0 && set.rows.length > 0 ? (
                        <button
                          type="button"
                          onClick={() => handleCopyCsv(setKey, set.columns, set.rows)}
                          className="inline-flex items-center gap-1 rounded border border-relata-border-default bg-relata-white px-2 py-0.5 text-[11px] font-medium text-relata-text-primary hover:border-relata-blue hover:text-relata-blue"
                        >
                          {copiedSetKey === setKey ? (
                            <>
                              <Check className="h-3 w-3 text-callout-tip-border" aria-hidden="true" />
                              <span>Kopyalandı</span>
                            </>
                          ) : (
                            <>
                              <Copy className="h-3 w-3" aria-hidden="true" />
                              <span>CSV Kopyala</span>
                            </>
                          )}
                        </button>
                      ) : null}
                    </div>

                    {set.columns.length === 0 ? (
                      <div className="p-4 text-xs text-relata-text-secondary">
                        Sonuç kümesi boş.
                      </div>
                    ) : (
                      <div className="max-h-64 overflow-auto">
                        <table className="w-full border-collapse text-left text-xs">
                          <thead className="sticky top-0 z-10 bg-relata-navy text-relata-white">
                            <tr>
                              {set.columns.map((colName) => (
                                <th
                                  key={colName}
                                  className="whitespace-nowrap border-b border-relata-dark-grid px-3 py-2 font-mono text-[11px] font-semibold"
                                >
                                  {colName}
                                </th>
                              ))}
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-relata-border-subtle">
                            {set.rows.length === 0 ? (
                              <tr>
                                <td
                                  colSpan={set.columns.length}
                                  className="px-3 py-4 text-center text-xs text-relata-text-secondary"
                                >
                                  Sorgu 0 satır döndürdü.
                                </td>
                              </tr>
                            ) : (
                              set.rows.map((row, rIdx) => (
                                <tr key={rIdx} className="hover:bg-relata-surface-hover">
                                  {set.columns.map((colName) => (
                                    <td
                                      key={colName}
                                      className="max-w-[260px] truncate whitespace-nowrap px-3 py-1.5 font-mono text-[11px] text-relata-text-body"
                                    >
                                      {formatSqlCellValue(row[colName])}
                                    </td>
                                  ))}
                                </tr>
                              ))
                            )}
                          </tbody>
                        </table>
                      </div>
                    )}
                  </div>
                );
              })
            )}
          </div>
        ) : null}
      </div>
    </Modal>
  );
}
