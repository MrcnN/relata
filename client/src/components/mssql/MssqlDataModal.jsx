import {
  ArrowDown,
  ArrowUp,
  ArrowUpDown,
  Check,
  ChevronLeft,
  ChevronRight,
  Pencil,
  Plus,
  RefreshCw,
  Search,
  Table,
  Trash2,
  X,
} from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { mssqlApi } from '../../services/apiClient.js';
import { Badge, Button, Callout, Modal } from '../ui/index.js';
import { formatEditableValue, formatSqlCellValue } from './mssqlFormatters.jsx';

const INPUT_CLASS =
  'w-full rounded-md border border-relata-border-default bg-relata-white px-2.5 py-1.5 font-mono text-xs text-relata-text-primary focus:border-relata-blue focus:outline-none focus:ring-2 focus:ring-relata-blue/25';

function ColumnValueControl({ col, value, onChange, id, compact = false }) {
  const isBit = col.dataType?.toLowerCase() === 'bit';
  const isRequired = !col.isNullable && !col.hasDefault && !compact;
  const controlClass = compact
    ? 'min-w-[110px] w-full rounded border border-relata-blue/60 bg-relata-white px-2 py-1 font-mono text-[11px] text-relata-text-primary focus:border-relata-blue focus:outline-none focus:ring-1 focus:ring-relata-blue'
    : `mt-1 ${INPUT_CLASS}`;

  if (isBit) {
    return (
      <select
        id={id}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className={controlClass}
      >
        <option value="">
          {col.isNullable ? 'NULL' : col.hasDefault && !compact ? '(Varsayılan)' : 'Seçin'}
        </option>
        <option value="1">1 (true)</option>
        <option value="0">0 (false)</option>
      </select>
    );
  }

  return (
    <input
      id={id}
      type="text"
      required={isRequired}
      value={value}
      onChange={(e) => onChange(e.target.value)}
      placeholder={
        col.isNullable
          ? 'NULL'
          : col.hasDefault && !compact
            ? 'Varsayılan değer'
            : `${col.dataType}`
      }
      className={controlClass}
    />
  );
}

/**
 * Seçili SQL Server tablosunun satır verilerini arama/sıralama/sayfalama ve INSERT / UPDATE / DELETE ile yöneten modal.
 */
export function MssqlDataModal({ isOpen, onClose, target, connection, onRowInserted }) {
  const [columns, setColumns] = useState([]);
  const [rows, setRows] = useState([]);
  const [totalCount, setTotalCount] = useState(0);
  const [totalPages, setTotalPages] = useState(1);

  const [searchInput, setSearchInput] = useState('');
  const [activeSearch, setActiveSearch] = useState('');
  const [orderBy, setOrderBy] = useState('');
  const [orderDir, setOrderDir] = useState('ASC');
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(50);

  const [isLoading, setIsLoading] = useState(false);
  const [isInserting, setIsInserting] = useState(false);
  const [showInsertForm, setShowInsertForm] = useState(true);
  const [formValues, setFormValues] = useState({});

  const [editingRowIndex, setEditingRowIndex] = useState(null);
  const [originalEditValues, setOriginalEditValues] = useState({});
  const [editValues, setEditValues] = useState({});
  const [isSavingEdit, setIsSavingEdit] = useState(false);

  const [confirmDeleteIndex, setConfirmDeleteIndex] = useState(null);
  const [isDeletingRow, setIsDeletingRow] = useState(false);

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
        {
          search: activeSearch,
          orderBy,
          orderDir,
          page,
          pageSize,
        }
      );
      setColumns(data.columns || []);
      setRows(data.rows || []);
      setTotalCount(Number(data.totalCount) ?? (data.rows?.length || 0));
      setTotalPages(Math.max(1, Number(data.totalPages) || 1));
      setEditingRowIndex(null);
      setConfirmDeleteIndex(null);
    } catch (error) {
      setErrorMessage(error.message || 'Tablo verileri okunamadı.');
    } finally {
      setIsLoading(false);
    }
  }, [connection, target, activeSearch, orderBy, orderDir, page, pageSize]);

  useEffect(() => {
    if (isOpen && target) {
      setSearchInput('');
      setActiveSearch('');
      setOrderBy('');
      setOrderDir('ASC');
      setPage(1);
      setFormValues({});
      setEditingRowIndex(null);
      setConfirmDeleteIndex(null);
      setSuccessMessage('');
      setErrorMessage('');
    }
  }, [isOpen, target]);

  useEffect(() => {
    if (isOpen && target) {
      loadRows();
    }
  }, [isOpen, target, loadRows]);

  const editableColumns = columns.filter((c) => !c.isIdentity && !c.isComputed);
  const pkColumns = columns.filter((c) => c.isPrimaryKey);
  const hasPrimaryKey = pkColumns.length > 0;

  const buildPrimaryKeyPayload = (row) => {
    const pkPayload = {};
    for (const pkCol of pkColumns) {
      pkPayload[pkCol.name] = row[pkCol.name];
    }
    return pkPayload;
  };

  const handleSearchSubmit = (event) => {
    event.preventDefault();
    setPage(1);
    setActiveSearch(searchInput.trim());
  };

  const handleClearSearch = () => {
    setSearchInput('');
    setPage(1);
    setActiveSearch('');
  };

  const handleToggleSort = (colName) => {
    setPage(1);
    if (orderBy === colName) {
      setOrderDir((prev) => (prev === 'ASC' ? 'DESC' : 'ASC'));
    } else {
      setOrderBy(colName);
      setOrderDir('ASC');
    }
  };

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

  const handleStartEdit = (rowIndex, row) => {
    const initial = {};
    for (const col of editableColumns) {
      initial[col.name] = formatEditableValue(row[col.name]);
    }
    setOriginalEditValues(initial);
    setEditValues(initial);
    setEditingRowIndex(rowIndex);
    setConfirmDeleteIndex(null);
    setErrorMessage('');
    setSuccessMessage('');
  };

  const handleSaveEdit = async (row) => {
    if (!target) return;

    const changedValues = {};
    for (const col of editableColumns) {
      if ((editValues[col.name] ?? '') !== (originalEditValues[col.name] ?? '')) {
        changedValues[col.name] = editValues[col.name] ?? '';
      }
    }

    if (Object.keys(changedValues).length === 0) {
      setEditingRowIndex(null);
      return;
    }

    setIsSavingEdit(true);
    setErrorMessage('');
    setSuccessMessage('');
    try {
      await mssqlApi.updateRow(
        connection,
        target.database,
        target.schema || 'dbo',
        target.table,
        buildPrimaryKeyPayload(row),
        changedValues
      );
      setSuccessMessage('Kayıt SQL Server üzerinde güncellendi.');
      await loadRows();
      if (onRowInserted) onRowInserted();
    } catch (error) {
      setErrorMessage(error.message || 'Kayıt güncellenemedi.');
    } finally {
      setIsSavingEdit(false);
    }
  };

  const handleConfirmDelete = async (row) => {
    if (!target) return;

    setIsDeletingRow(true);
    setErrorMessage('');
    setSuccessMessage('');
    try {
      await mssqlApi.deleteRow(
        connection,
        target.database,
        target.schema || 'dbo',
        target.table,
        buildPrimaryKeyPayload(row)
      );
      setSuccessMessage('Kayıt SQL Server tablosundan silindi.');
      await loadRows();
      if (onRowInserted) onRowInserted();
    } catch (error) {
      setErrorMessage(error.message || 'Kayıt silinemedi.');
    } finally {
      setIsDeletingRow(false);
    }
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title={target ? `${target.database} · ${target.schema || 'dbo'}.${target.table}` : 'Tablo Verisi'}
      description="Microsoft SQL Server üzerindeki canlı verileri arayın, sıralayın, ekleyin, güncelleyin veya silin."
      size="xl"
      footer={
        <div className="flex w-full flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 text-xs text-relata-text-secondary">
            <span>Sayfa başı:</span>
            <select
              aria-label="Sayfa başına kayıt sayısı"
              value={pageSize}
              onChange={(e) => {
                setPage(1);
                setPageSize(Number(e.target.value));
              }}
              className="rounded border border-relata-border-default bg-relata-white px-2 py-1 font-mono text-xs text-relata-text-primary focus:border-relata-blue focus:outline-none"
            >
              {[25, 50, 100].map((sz) => (
                <option key={sz} value={sz}>
                  {sz}
                </option>
              ))}
            </select>
            <span className="font-mono">
              Sayfa {page} / {totalPages} · Toplam {totalCount} kayıt
            </span>
          </div>

          <div className="flex items-center gap-2">
            <Button
              variant="secondary"
              size="sm"
              disabled={isLoading || page <= 1}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
            >
              <ChevronLeft className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Önceki</span>
            </Button>
            <Button
              variant="secondary"
              size="sm"
              disabled={isLoading || page >= totalPages}
              onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
            >
              <span>Sonraki</span>
              <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
            </Button>
            <Button variant="secondary" onClick={onClose}>
              Kapat
            </Button>
          </div>
        </div>
      }
    >
      <div className="space-y-4">
        {/* Üst Araç Şeridi: Arama + Yenile + Form Aç/Kapa */}
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2 text-xs text-relata-text-secondary">
            <Table className="h-4 w-4 text-relata-blue" aria-hidden="true" />
            <span className="font-mono font-semibold text-relata-text-primary">
              {rows.length} kayıt gösteriliyor
            </span>
            {activeSearch ? (
              <span className="rounded bg-callout-info-bg px-2 py-0.5 text-[11px] font-medium text-relata-blue">
                Filtre: &quot;{activeSearch}&quot;
              </span>
            ) : null}
            {columns.length > 0 && !hasPrimaryKey ? (
              <span className="rounded bg-callout-warning-bg px-2 py-0.5 text-[11px] font-medium text-callout-warning-text">
                PK yok · Satır düzenleme/silme kapalı
              </span>
            ) : null}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <form onSubmit={handleSearchSubmit} className="flex items-center gap-1">
              <div className="relative">
                <Search
                  className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-relata-text-secondary"
                  aria-hidden="true"
                />
                <input
                  type="text"
                  value={searchInput}
                  onChange={(e) => setSearchInput(e.target.value)}
                  placeholder="Tabloda ara..."
                  aria-label="Tabloda ara"
                  className="w-44 rounded-md border border-relata-border-default bg-relata-white py-1.5 pl-8 pr-7 text-xs text-relata-text-primary focus:border-relata-blue focus:outline-none focus:ring-2 focus:ring-relata-blue/25"
                />
                {searchInput || activeSearch ? (
                  <button
                    type="button"
                    onClick={handleClearSearch}
                    title="Aramayı temizle"
                    aria-label="Aramayı temizle"
                    className="absolute right-1.5 top-1/2 -translate-y-1/2 rounded p-0.5 text-relata-text-secondary hover:text-relata-text-primary"
                  >
                    <X className="h-3 w-3" aria-hidden="true" />
                  </button>
                ) : null}
              </div>
              <Button type="submit" variant="secondary" size="sm" disabled={isLoading}>
                Ara
              </Button>
            </form>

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
          <Callout variant="tip" title="İşlem Başarılı">
            {successMessage}
          </Callout>
        ) : null}

        {/* Yeni Veri Ekleme Formu */}
        {showInsertForm && columns.length > 0 ? (
          <form
            onSubmit={handleInsert}
            className="space-y-3 rounded-xl border border-relata-border-subtle bg-relata-surface-panel p-4"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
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
                  const isRequired = !col.isNullable && !col.hasDefault;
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

                      <ColumnValueControl
                        id={`row-input-${col.name}`}
                        col={col}
                        value={formValues[col.name] ?? ''}
                        onChange={(nextVal) =>
                          setFormValues((prev) => ({ ...prev, [col.name]: nextVal }))
                        }
                      />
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
        <div className="max-h-[40vh] overflow-auto rounded-xl border border-relata-border-subtle bg-relata-white">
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
              {activeSearch
                ? 'Arama kriterine uyan kayıt bulunamadı.'
                : 'Bu tabloda henüz veri yok. Yukarıdaki formdan ilk satırı ekleyebilirsiniz.'}
            </div>
          ) : (
            <table className="w-full border-collapse text-left text-xs">
              <thead className="sticky top-0 z-10 bg-relata-navy text-relata-white">
                <tr>
                  {columns.map((col) => {
                    const isSorted = orderBy === col.name;
                    return (
                      <th
                        key={col.name}
                        className="whitespace-nowrap border-b border-relata-dark-grid px-3 py-2 font-mono text-[11px] font-semibold"
                      >
                        <button
                          type="button"
                          onClick={() => handleToggleSort(col.name)}
                          title={`${col.name} kolonuna göre sırala`}
                          className="inline-flex items-center gap-1.5 text-left transition-colors hover:text-relata-eyebrow"
                        >
                          <span>{col.name}</span>
                          {col.isPrimaryKey ? (
                            <span className="rounded bg-relata-dark-canvas px-1 py-0.5 text-[9px] text-relata-eyebrow">
                              PK
                            </span>
                          ) : null}
                          {isSorted ? (
                            orderDir === 'DESC' ? (
                              <ArrowDown className="h-3 w-3 text-relata-blue" aria-hidden="true" />
                            ) : (
                              <ArrowUp className="h-3 w-3 text-relata-blue" aria-hidden="true" />
                            )
                          ) : (
                            <ArrowUpDown className="h-3 w-3 opacity-45" aria-hidden="true" />
                          )}
                        </button>
                      </th>
                    );
                  })}
                  {hasPrimaryKey ? (
                    <th className="whitespace-nowrap border-b border-relata-dark-grid px-3 py-2 text-right font-mono text-[11px] font-semibold">
                      İşlem
                    </th>
                  ) : null}
                </tr>
              </thead>
              <tbody className="divide-y divide-relata-border-subtle">
                {rows.map((row, rIdx) => {
                  const isEditing = editingRowIndex === rIdx;
                  const isConfirmingDelete = confirmDeleteIndex === rIdx;

                  return (
                    <tr
                      key={rIdx}
                      className={isEditing ? 'bg-callout-info-bg/40' : 'hover:bg-relata-surface-hover'}
                    >
                      {columns.map((col) => {
                        const canEditCell = isEditing && !col.isIdentity && !col.isComputed;
                        return (
                          <td
                            key={col.name}
                            className="max-w-[240px] truncate whitespace-nowrap px-3 py-2 font-mono text-[11px] text-relata-text-body"
                          >
                            {canEditCell ? (
                              <ColumnValueControl
                                compact
                                col={col}
                                value={editValues[col.name] ?? ''}
                                onChange={(nextVal) =>
                                  setEditValues((prev) => ({ ...prev, [col.name]: nextVal }))
                                }
                              />
                            ) : (
                              formatSqlCellValue(row[col.name])
                            )}
                          </td>
                        );
                      })}

                      {hasPrimaryKey ? (
                        <td className="whitespace-nowrap px-3 py-2 text-right">
                          {isEditing ? (
                            <div className="inline-flex items-center gap-1">
                              <button
                                type="button"
                                disabled={isSavingEdit}
                                onClick={() => handleSaveEdit(row)}
                                title="Değişiklikleri kaydet"
                                aria-label="Değişiklikleri kaydet"
                                className="inline-flex items-center gap-1 rounded bg-relata-blue px-2 py-1 text-[11px] font-semibold text-relata-white transition-colors hover:bg-relata-blue/90 disabled:opacity-50"
                              >
                                <Check className="h-3 w-3" aria-hidden="true" />
                                <span>{isSavingEdit ? '...' : 'Kaydet'}</span>
                              </button>
                              <button
                                type="button"
                                disabled={isSavingEdit}
                                onClick={() => setEditingRowIndex(null)}
                                title="Düzenlemeyi iptal et"
                                aria-label="Düzenlemeyi iptal et"
                                className="rounded border border-relata-border-default bg-relata-white p-1 text-relata-text-secondary hover:bg-relata-surface-hover"
                              >
                                <X className="h-3 w-3" aria-hidden="true" />
                              </button>
                            </div>
                          ) : isConfirmingDelete ? (
                            <div className="inline-flex items-center gap-1">
                              <button
                                type="button"
                                disabled={isDeletingRow}
                                onClick={() => handleConfirmDelete(row)}
                                aria-label="Silmeyi onayla"
                                className="inline-flex items-center gap-1 rounded bg-relata-red px-2 py-1 text-[11px] font-semibold text-relata-white transition-colors hover:bg-relata-red-hover disabled:opacity-50"
                              >
                                <Trash2 className="h-3 w-3" aria-hidden="true" />
                                <span>{isDeletingRow ? '...' : 'Sil'}</span>
                              </button>
                              <button
                                type="button"
                                disabled={isDeletingRow}
                                onClick={() => setConfirmDeleteIndex(null)}
                                aria-label="Silmeyi iptal et"
                                className="rounded border border-relata-border-default bg-relata-white px-2 py-1 text-[11px] font-medium text-relata-text-secondary hover:bg-relata-surface-hover"
                              >
                                İptal
                              </button>
                            </div>
                          ) : (
                            <div className="inline-flex items-center gap-1">
                              <button
                                type="button"
                                onClick={() => handleStartEdit(rIdx, row)}
                                title="Satırı düzenle"
                                aria-label="Satırı düzenle"
                                className="rounded border border-relata-border-subtle bg-relata-white p-1.5 text-relata-text-secondary transition-colors hover:border-relata-blue hover:text-relata-blue focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-relata-blue"
                              >
                                <Pencil className="h-3 w-3" aria-hidden="true" />
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  setConfirmDeleteIndex(rIdx);
                                  setEditingRowIndex(null);
                                }}
                                title="Satırı sil"
                                aria-label="Satırı sil"
                                className="rounded border border-relata-border-subtle bg-relata-white p-1.5 text-relata-text-secondary transition-colors hover:border-relata-red hover:text-relata-red focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-relata-red"
                              >
                                <Trash2 className="h-3 w-3" aria-hidden="true" />
                              </button>
                            </div>
                          )}
                        </td>
                      ) : null}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          )}
        </div>
      </div>
    </Modal>
  );
}
