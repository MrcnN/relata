import { Plus, RefreshCw, Table } from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { mssqlApi } from '../../services/apiClient.js';
import { Badge, Button, Callout, Modal } from '../ui/index.js';

function formatCellValue(val) {
  if (val === null || val === undefined) {
    return <span className="italic text-relata-text-secondary">NULL</span>;
  }
  if (typeof val === 'boolean') {
    return (
      <span className="font-mono text-[11px] font-semibold text-relata-blue">
        {val ? '1 (true)' : '0 (false)'}
      </span>
    );
  }
  if (typeof val === 'object') {
    return JSON.stringify(val);
  }
  return String(val);
}

/**
 * Seçili SQL Server tablosunun satır verilerini görüntüleyen ve yeni veri (INSERT) ekleyen modal.
 */
export function MssqlDataModal({ isOpen, onClose, target, connection, onRowInserted }) {
  const [columns, setColumns] = useState([]);
  const [rows, setRows] = useState([]);
  const [isLoading, setIsLoading] = useState(false);
  const [isInserting, setIsInserting] = useState(false);
  const [showInsertForm, setShowInsertForm] = useState(true);
  const [formValues, setFormValues] = useState({});
  const [errorMessage, setErrorMessage] = useState('');
  const [successMessage, setSuccessMessage] = useState('');

  const loadRows = useCallback(async () => {
    if (!target?.database || !target?.table) return;
    setIsLoading(true);
    setErrorMessage('');
    try {
      const data = await mssqlApi.fetchRows(
        connection,
        target.database,
        target.schema || 'dbo',
        target.table,
        100
      );
      setColumns(data.columns || []);
      setRows(data.rows || []);
    } catch (error) {
      setErrorMessage(error.message || 'Tablo verileri okunamadı.');
    } finally {
      setIsLoading(false);
    }
  }, [connection, target]);

  useEffect(() => {
    if (isOpen && target) {
      setFormValues({});
      setSuccessMessage('');
      setErrorMessage('');
      loadRows();
    }
  }, [isOpen, target, loadRows]);

  const editableColumns = columns.filter((c) => !c.isIdentity && !c.isComputed);

  const handleInsert = async (event) => {
    event.preventDefault();
    if (!target) return;

    setIsInserting(true);
    setErrorMessage('');
    setSuccessMessage('');
    try {
      await mssqlApi.insertRow(
        connection,
        target.database,
        target.schema || 'dbo',
        target.table,
        formValues
      );
      setFormValues({});
      setSuccessMessage('Yeni satır SQL Server tablosuna eklendi.');
      await loadRows();
      if (onRowInserted) onRowInserted();
    } catch (error) {
      setErrorMessage(error.message || 'Satır eklenemedi.');
    } finally {
      setIsInserting(false);
    }
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title={target ? `${target.database} · ${target.schema || 'dbo'}.${target.table}` : 'Tablo Verisi'}
      description="Microsoft SQL Server üzerindeki canlı verileri görüntüleyin ve yeni satır ekleyin."
      size="xl"
      footer={
        <Button variant="secondary" onClick={onClose}>
          Kapat
        </Button>
      }
    >
      <div className="space-y-4">
        {/* Üst Araç Şeridi */}
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 text-xs text-relata-text-secondary">
            <Table className="h-4 w-4 text-relata-blue" aria-hidden="true" />
            <span className="font-mono font-semibold text-relata-text-primary">
              {rows.length} kayıt gösteriliyor
            </span>
          </div>

          <div className="flex items-center gap-2">
            <Button variant="secondary" size="sm" onClick={loadRows} disabled={isLoading}>
              <RefreshCw className={`h-3.5 w-3.5 ${isLoading ? 'animate-spin' : ''}`} aria-hidden="true" />
              <span>Yenile</span>
            </Button>
            <Button
              variant={showInsertForm ? 'secondary' : 'primary'}
              size="sm"
              onClick={() => setShowInsertForm((prev) => !prev)}
            >
              <Plus className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{showInsertForm ? 'Veri Formunu Gizle' : 'Yeni Veri Ekle'}</span>
            </Button>
          </div>
        </div>

        {errorMessage ? (
          <Callout variant="danger" title="SQL Server Hatası">
            {errorMessage}
          </Callout>
        ) : null}

        {successMessage ? (
          <Callout variant="tip" title="Kayıt Eklendi">
            {successMessage}
          </Callout>
        ) : null}

        {/* Yeni Veri Ekleme Formu */}
        {showInsertForm && columns.length > 0 ? (
          <form
            onSubmit={handleInsert}
            className="space-y-3 rounded-xl border border-relata-border-subtle bg-relata-surface-panel p-4"
          >
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-xs font-semibold uppercase tracking-wider text-relata-text-primary">
                Yeni Satır Ekle (INSERT)
              </h3>
              <span className="text-[11px] text-relata-text-secondary">
                Identity ve varsayılan değerli alanları boş bırakabilirsiniz.
              </span>
            </div>

            {editableColumns.length === 0 ? (
              <p className="text-xs text-relata-text-secondary">
                Tüm kolonlar otomatik (Identity/Computed) üretiliyor; doğrudan ekleme yapabilirsiniz.
              </p>
            ) : (
              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                {editableColumns.map((col) => {
                  const isBit = col.dataType?.toLowerCase() === 'bit';
                  const isRequired = !col.isNullable && !col.hasDefault;
                  const val = formValues[col.name] ?? '';

                  return (
                    <div key={col.name}>
                      <div className="flex items-center justify-between gap-1">
                        <label
                          htmlFor={`row-input-${col.name}`}
                          className="truncate font-mono text-[11px] font-semibold text-relata-text-primary"
                        >
                          {col.name}
                          {isRequired ? <span className="ml-0.5 text-relata-red">*</span> : null}
                        </label>
                        <div className="flex shrink-0 items-center gap-1">
                          {col.isPrimaryKey ? <Badge variant="pk" /> : null}
                          <span className="font-mono text-[10px] text-relata-text-secondary">
                            {col.dataType}
                          </span>
                        </div>
                      </div>

                      {isBit ? (
                        <select
                          id={`row-input-${col.name}`}
                          value={val}
                          onChange={(e) =>
                            setFormValues((prev) => ({ ...prev, [col.name]: e.target.value }))
                          }
                          className="mt-1 w-full rounded-md border border-relata-border-default bg-relata-white px-2.5 py-1.5 font-mono text-xs text-relata-text-primary focus:border-relata-blue focus:outline-none focus:ring-2 focus:ring-relata-blue/25"
                        >
                          <option value="">
                            {col.hasDefault ? '(Varsayılan)' : col.isNullable ? 'NULL' : 'Seçin'}
                          </option>
                          <option value="1">1 (true)</option>
                          <option value="0">0 (false)</option>
                        </select>
                      ) : (
                        <input
                          id={`row-input-${col.name}`}
                          type="text"
                          required={isRequired}
                          value={val}
                          onChange={(e) =>
                            setFormValues((prev) => ({ ...prev, [col.name]: e.target.value }))
                          }
                          placeholder={
                            col.hasDefault
                              ? 'Varsayılan değer'
                              : col.isNullable
                                ? 'NULL'
                                : `${col.dataType} değer girin`
                          }
                          className="mt-1 w-full rounded-md border border-relata-border-default bg-relata-white px-2.5 py-1.5 font-mono text-xs text-relata-text-primary focus:border-relata-blue focus:outline-none focus:ring-2 focus:ring-relata-blue/25"
                        />
                      )}
                    </div>
                  );
                })}
              </div>
            )}

            <div className="flex justify-end">
              <Button type="submit" variant="primary" size="sm" disabled={isInserting}>
                <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                <span>{isInserting ? 'Ekleniyor...' : 'Veritabanına Ekle'}</span>
              </Button>
            </div>
          </form>
        ) : null}

        {/* Satır Veri Tablosu */}
        <div className="max-h-[42vh] overflow-auto rounded-xl border border-relata-border-subtle bg-relata-white">
          {isLoading ? (
            <div className="p-8 text-center text-xs text-relata-text-secondary">
              Veriler SQL Server&apos;dan yükleniyor...
            </div>
          ) : columns.length === 0 ? (
            <div className="p-8 text-center text-xs text-relata-text-secondary">
              Kolon bilgisi bulunamadı.
            </div>
          ) : rows.length === 0 ? (
            <div className="p-8 text-center text-xs text-relata-text-secondary">
              Bu tabloda henüz veri yok. Yukarıdaki formdan ilk satırı ekleyebilirsiniz.
            </div>
          ) : (
            <table className="w-full border-collapse text-left text-xs">
              <thead className="sticky top-0 z-10 bg-relata-navy text-relata-white">
                <tr>
                  {columns.map((col) => (
                    <th
                      key={col.name}
                      className="whitespace-nowrap border-b border-relata-dark-grid px-3 py-2 font-mono text-[11px] font-semibold"
                    >
                      {col.name}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-relata-border-subtle">
                {rows.map((row, rIdx) => (
                  <tr key={rIdx} className="hover:bg-relata-surface-hover">
                    {columns.map((col) => (
                      <td
                        key={col.name}
                        className="max-w-[240px] truncate whitespace-nowrap px-3 py-2 font-mono text-[11px] text-relata-text-body"
                      >
                        {formatCellValue(row[col.name])}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      </div>
    </Modal>
  );
}
