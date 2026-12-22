import { useReactFlow } from '@xyflow/react';
import { Check, Copy, Download, FileCode2, FileJson, Upload } from 'lucide-react';
import { useState } from 'react';
import { parseSchemaFromJson, serializeSchemaToJson } from '../../engine/schemaJson.js';
import { parseSqlToSchema } from '../../engine/sqlParser.js';
import { useSchemaStore } from '../../store/useSchemaStore.js';
import { Button, Callout, Modal } from '../ui/index.js';

const TABS = [
  { id: 'sql', label: 'SQL İçe Aktar', Icon: FileCode2 },
  { id: 'json', label: 'JSON İçe / Dışa Aktar', Icon: FileJson },
];

const SAMPLE_IMPORT_SQL = `CREATE TABLE "categories" (
  "id" SERIAL PRIMARY KEY,
  "name" VARCHAR(100) NOT NULL UNIQUE
);

CREATE TABLE "products" (
  "id" SERIAL PRIMARY KEY,
  "category_id" INT NOT NULL REFERENCES "categories" ("id") ON DELETE CASCADE,
  "title" VARCHAR(200) NOT NULL,
  "price" DECIMAL(10,2) NOT NULL DEFAULT 0.00
);`;

/**
 * JSON dışa/içe aktarma ve CREATE TABLE SQL metninden diyagram oluşturma modalı.
 */
export function ImportExportModal({ isOpen, onClose }) {
  const { fitView } = useReactFlow();
  const [activeTab, setActiveTab] = useState('sql');
  const [importMode, setImportMode] = useState('replace');
  const [sqlInput, setSqlInput] = useState('');
  const [jsonInput, setJsonInput] = useState('');
  const [errorMessage, setErrorMessage] = useState('');
  const [infoWarnings, setInfoWarnings] = useState([]);
  const [jsonCopied, setJsonCopied] = useState(false);

  const tables = useSchemaStore((state) => state.tables);
  const relations = useSchemaStore((state) => state.relations);
  const dialect = useSchemaStore((state) => state.dialect);
  const importSchema = useSchemaStore((state) => state.importSchema);

  const clearFeedback = () => {
    setErrorMessage('');
    setInfoWarnings([]);
  };

  const handleFileUpload = (event, target) => {
    const file = event.target.files?.[0];
    if (!file) return;
    clearFeedback();

    const reader = new FileReader();
    reader.onload = () => {
      const content = String(reader.result || '');
      if (target === 'sql') setSqlInput(content);
      else setJsonInput(content);
    };
    reader.onerror = () => {
      console.warn('Dosya okuma hatası:', reader.error);
      setErrorMessage('Seçilen dosya okunamadı.');
    };
    reader.readAsText(file, 'utf-8');
    event.target.value = '';
  };

  const finishImport = (result) => {
    importSchema({
      tables: result.tables,
      relations: result.relations,
      dialect: result.dialect,
      mode: importMode,
    });
    window.requestAnimationFrame(() => {
      fitView({ duration: 300, padding: 0.2 });
    });
    onClose();
  };

  const handleImportSql = () => {
    clearFeedback();
    try {
      const parsed = parseSqlToSchema(sqlInput);
      if (parsed.warnings.length > 0) {
        setInfoWarnings(parsed.warnings);
      }
      finishImport(parsed);
    } catch (error) {
      setErrorMessage(error.message || 'SQL ayrıştırılırken bir hata oluştu.');
    }
  };

  const handleImportJson = () => {
    clearFeedback();
    try {
      const parsed = parseSchemaFromJson(jsonInput);
      if (parsed.validation.hasBlockingErrors) {
        setInfoWarnings(
          parsed.validation.diagnostics
            .filter((d) => d.level === 'danger')
            .map((d) => d.message)
        );
      }
      finishImport(parsed);
    } catch (error) {
      setErrorMessage(error.message || 'JSON şeması okunurken bir hata oluştu.');
    }
  };

  const handleDownloadJson = () => {
    const content = serializeSchemaToJson(tables, relations, dialect);
    const blob = new Blob([content], { type: 'application/json;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = 'relata-schema.json';
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
  };

  const handleCopyJson = async () => {
    clearFeedback();
    try {
      const content = serializeSchemaToJson(tables, relations, dialect);
      await navigator.clipboard.writeText(content);
      setJsonCopied(true);
      window.setTimeout(() => setJsonCopied(false), 2000);
    } catch (error) {
      console.warn('JSON panoya kopyalanamadı:', error);
      setErrorMessage('Panoya kopyalama başarısız oldu.');
    }
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title="Şema İçe / Dışa Aktar"
      description="CREATE TABLE SQL metninden diyagram oluşturun veya JSON formatında yedekleyin."
      size="lg"
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            Kapat
          </Button>
          {activeTab === 'sql' ? (
            <Button variant="primary" onClick={handleImportSql} disabled={!sqlInput.trim()}>
              <Upload className="h-4 w-4" aria-hidden="true" />
              <span>SQL&apos;i Tuvale Aktar</span>
            </Button>
          ) : (
            <Button variant="primary" onClick={handleImportJson} disabled={!jsonInput.trim()}>
              <Upload className="h-4 w-4" aria-hidden="true" />
              <span>JSON&apos;ı Tuvale Aktar</span>
            </Button>
          )}
        </>
      }
    >
      <div className="space-y-4">
        {/* Sekme Seçici */}
        <div className="flex border-b border-relata-border-subtle">
          {TABS.map(({ id, label, Icon }) => {
            const isActive = activeTab === id;
            return (
              <button
                key={id}
                type="button"
                onClick={() => {
                  setActiveTab(id);
                  clearFeedback();
                }}
                className={[
                  'inline-flex items-center gap-2 border-b-2 px-4 py-2 text-xs font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-relata-blue',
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

        {/* İçe Aktarma Modu Seçimi */}
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-relata-border-subtle bg-relata-surface-panel px-3 py-2">
          <span className="text-xs font-medium text-relata-text-body">
            İçe aktarma davranışı (Ctrl+Z ile geri alınabilir):
          </span>
          <div className="inline-flex rounded-md border border-relata-border-default bg-relata-white p-0.5">
            {[
              { id: 'replace', label: 'Üzerine Yaz' },
              { id: 'merge', label: 'Mevcut Tuvale Ekle' },
            ].map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setImportMode(opt.id)}
                className={[
                  'rounded px-2.5 py-1 text-xs font-semibold transition-colors',
                  importMode === opt.id
                    ? 'bg-relata-blue text-relata-white'
                    : 'text-relata-text-secondary hover:text-relata-text-primary',
                ].join(' ')}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>

        {errorMessage ? (
          <Callout variant="danger" title="İçe Aktarma Hatası">
            {errorMessage}
          </Callout>
        ) : null}

        {infoWarnings.length > 0 ? (
          <Callout variant="warning" title="Ayrıştırma / Doğrulama Notları">
            <ul className="list-disc pl-4">
              {infoWarnings.map((w, i) => (
                <li key={i}>{w}</li>
              ))}
            </ul>
          </Callout>
        ) : null}

        {activeTab === 'sql' ? (
          <div className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <label
                htmlFor="sql-import-textarea"
                className="text-xs font-semibold text-relata-text-primary"
              >
                PostgreSQL veya MySQL DDL Yapıştırın
              </label>
              <div className="flex items-center gap-2">
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => {
                    clearFeedback();
                    setSqlInput(SAMPLE_IMPORT_SQL);
                  }}
                >
                  Örnek SQL Doldur
                </Button>
                <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-md border border-relata-border-default bg-relata-white px-2.5 py-1 text-xs font-medium text-relata-text-primary hover:bg-relata-surface-hover">
                  <Upload className="h-3.5 w-3.5 text-relata-blue" aria-hidden="true" />
                  <span>.sql Dosyası Seç</span>
                  <input
                    type="file"
                    accept=".sql,.txt"
                    className="sr-only"
                    onChange={(event) => handleFileUpload(event, 'sql')}
                  />
                </label>
              </div>
            </div>

            <textarea
              id="sql-import-textarea"
              rows={9}
              value={sqlInput}
              onChange={(event) => {
                setSqlInput(event.target.value);
                if (errorMessage) clearFeedback();
              }}
              placeholder='CREATE TABLE "users" ( "id" UUID PRIMARY KEY, "email" VARCHAR(255) NOT NULL UNIQUE );'
              className="w-full rounded-lg border border-relata-border-default bg-relata-navy p-3 font-mono text-xs leading-relaxed text-relata-white placeholder:text-relata-white/40 focus:border-relata-blue focus:outline-none focus:ring-2 focus:ring-relata-blue/40"
            />
          </div>
        ) : (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-relata-border-subtle bg-relata-surface-panel p-3">
              <div>
                <p className="text-xs font-semibold text-relata-text-primary">
                  Mevcut Şemayı JSON Olarak Dışa Aktar
                </p>
                <p className="text-[11px] text-relata-text-secondary">
                  {tables.length} tablo ve {relations.length} ilişkiyi konumlarıyla birlikte yedekler.
                </p>
              </div>
              <div className="flex items-center gap-2">
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={handleCopyJson}
                  disabled={tables.length === 0}
                >
                  {jsonCopied ? (
                    <>
                      <Check className="h-3.5 w-3.5 text-callout-tip-border" aria-hidden="true" />
                      <span>Kopyalandı</span>
                    </>
                  ) : (
                    <>
                      <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Kopyala</span>
                    </>
                  )}
                </Button>
                <Button
                  variant="primary"
                  size="sm"
                  onClick={handleDownloadJson}
                  disabled={tables.length === 0}
                >
                  <Download className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>.json İndir</span>
                </Button>
              </div>
            </div>

            <div className="space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <label
                  htmlFor="json-import-textarea"
                  className="text-xs font-semibold text-relata-text-primary"
                >
                  JSON Şema İçe Aktar
                </label>
                <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-md border border-relata-border-default bg-relata-white px-2.5 py-1 text-xs font-medium text-relata-text-primary hover:bg-relata-surface-hover">
                  <Upload className="h-3.5 w-3.5 text-relata-blue" aria-hidden="true" />
                  <span>.json Dosyası Seç</span>
                  <input
                    type="file"
                    accept=".json,application/json"
                    className="sr-only"
                    onChange={(event) => handleFileUpload(event, 'json')}
                  />
                </label>
              </div>

              <textarea
                id="json-import-textarea"
                rows={7}
                value={jsonInput}
                onChange={(event) => {
                  setJsonInput(event.target.value);
                  if (errorMessage) clearFeedback();
                }}
                placeholder='{ "tables": [...], "relations": [...] }'
                className="w-full rounded-lg border border-relata-border-default bg-relata-white p-3 font-mono text-xs leading-relaxed text-relata-text-primary focus:border-relata-blue focus:outline-none focus:ring-2 focus:ring-relata-blue/25"
              />
            </div>
          </div>
        )}
      </div>
    </Modal>
  );
}
