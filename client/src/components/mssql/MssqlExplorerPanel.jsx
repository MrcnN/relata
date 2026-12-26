import { useReactFlow } from '@xyflow/react';
import {
  ArrowDownToLine,
  ChevronDown,
  ChevronRight,
  Database,
  Eye,
  FileCode2,
  GitCompareArrows,
  Plus,
  RefreshCw,
  Server,
  Settings2,
  Table2,
  Terminal,
  Upload,
  X,
} from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { mssqlApi } from '../../services/apiClient.js';
import { autoLayoutTables } from '../../store/autoLayout.js';
import { useSchemaStore } from '../../store/useSchemaStore.js';
import { Button, Callout, Modal } from '../ui/index.js';

const INPUT_CLASS =
  'w-full rounded-md border border-relata-border-default bg-relata-white px-2.5 py-1.5 text-xs text-relata-text-primary focus:border-relata-blue focus:outline-none focus:ring-2 focus:ring-relata-blue/25';

const SYSTEM_DB_NAMES = new Set(['master', 'tempdb', 'model', 'msdb']);

/**
 * Sol MSSQL Gezgini paneli:
 * SQL Server'a bağlanır, yeni veritabanı oluşturur, tabloları ER tuvaline aktarır,
 * tuvaldeki şemayı SQL Server'a uygular ve seçilen tablonun canlı veri modalını açar.
 */
export function MssqlExplorerPanel({
  connection,
  onChangeConnection,
  selectedDatabase,
  onChangeDatabase,
  refreshSignal,
  onOpenTableData,
  onOpenObject,
  onOpenSchemaDiff,
  onOpenQueryConsole,
  onClose,
}) {
  const { fitView } = useReactFlow();

  const [showConnForm, setShowConnForm] = useState(false);
  const [draftConn, setDraftConn] = useState(connection);

  const [showCreateDb, setShowCreateDb] = useState(false);
  const [newDbName, setNewDbName] = useState('');
  const [isCreatingDb, setIsCreatingDb] = useState(false);

  const [isApplyModalOpen, setIsApplyModalOpen] = useState(false);
  const [isApplyingSchema, setIsApplyingSchema] = useState(false);
  const [applyResult, setApplyResult] = useState(null);
  const [applyError, setApplyError] = useState('');

  const [serverLabel, setServerLabel] = useState('');
  const [databases, setDatabases] = useState([]);
  const [tables, setTables] = useState([]);
  const [views, setViews] = useState([]);
  const [procedures, setProcedures] = useState([]);
  const [activeObjectTab, setActiveObjectTab] = useState('tables');
  const [selectedTableKeys, setSelectedTableKeys] = useState(new Set());
  const [importMode, setImportMode] = useState('replace');

  const [isLoadingDbs, setIsLoadingDbs] = useState(false);
  const [isLoadingTables, setIsLoadingTables] = useState(false);
  const [isIntrospecting, setIsIntrospecting] = useState(false);
  const [errorMessage, setErrorMessage] = useState('');

  const projectName = useSchemaStore((state) => state.projectName);
  const canvasTables = useSchemaStore((state) => state.tables);
  const canvasRelations = useSchemaStore((state) => state.relations);
  const importSchema = useSchemaStore((state) => state.importSchema);

  const fetchDatabases = useCallback(
    async (connConfig, preferredDb = '') => {
      setIsLoadingDbs(true);
      setErrorMessage('');
      try {
        const data = await mssqlApi.listDatabases(connConfig);
        const dbList = data.databases || [];
        setServerLabel(data.serverName || connConfig.server);
        setDatabases(dbList);

        if (preferredDb && dbList.some((d) => d.name === preferredDb)) {
          onChangeDatabase(preferredDb);
          return;
        }

        const userDbs = dbList.filter((d) => !d.isSystem);
        const currentlyValid = dbList.some((d) => d.name === selectedDatabase);

        if (!currentlyValid) {
          const projectMatched = userDbs.find(
            (d) => d.name.toLowerCase() === String(projectName || '').trim().toLowerCase()
          );
          const fallbackDb = projectMatched?.name || userDbs[0]?.name || dbList[0]?.name || '';
          if (fallbackDb) {
            onChangeDatabase(fallbackDb);
          }
        }
      } catch (error) {
        setDatabases([]);
        setTables([]);
        setErrorMessage(error.message || 'SQL Server bağlantısı kurulamadı.');
      } finally {
        setIsLoadingDbs(false);
      }
    },
    [selectedDatabase, onChangeDatabase, projectName]
  );

  const fetchTables = useCallback(async (connConfig, dbName) => {
    if (!dbName) {
      setTables([]);
      setViews([]);
      setProcedures([]);
      return;
    }
    setIsLoadingTables(true);
    setErrorMessage('');
    try {
      const data = await mssqlApi.listTables(connConfig, dbName);
      const list = data.tables || [];
      setTables(list);
      setViews(data.views || []);
      setProcedures(data.procedures || []);
      setSelectedTableKeys(new Set(list.map((t) => t.fullName)));
    } catch (error) {
      setTables([]);
      setViews([]);
      setProcedures([]);
      setErrorMessage(error.message || 'Nesne listesi alınamadı.');
    } finally {
      setIsLoadingTables(false);
    }
  }, []);

  useEffect(() => {
    fetchDatabases(connection);
  }, [connection, fetchDatabases]);

  useEffect(() => {
    if (selectedDatabase) {
      fetchTables(connection, selectedDatabase);
    }
  }, [connection, selectedDatabase, refreshSignal, fetchTables]);

  const handleApplyConnection = (event) => {
    event.preventDefault();
    onChangeConnection({ ...draftConn });
    setShowConnForm(false);
  };

  const handleCreateDatabase = async (event) => {
    event.preventDefault();
    const trimmed = newDbName.trim();
    if (!trimmed) return;

    setIsCreatingDb(true);
    setErrorMessage('');
    try {
      const created = await mssqlApi.createDatabase(connection, trimmed);
      setNewDbName('');
      setShowCreateDb(false);
      await fetchDatabases(connection, created.database);
    } catch (error) {
      setErrorMessage(error.message || 'Veritabanı oluşturulamadı.');
    } finally {
      setIsCreatingDb(false);
    }
  };

  const toggleTableSelection = (fullName) => {
    setSelectedTableKeys((prev) => {
      const next = new Set(prev);
      if (next.has(fullName)) next.delete(fullName);
      else next.add(fullName);
      return next;
    });
  };

  const handleToggleAll = () => {
    if (selectedTableKeys.size === tables.length) {
      setSelectedTableKeys(new Set());
    } else {
      setSelectedTableKeys(new Set(tables.map((t) => t.fullName)));
    }
  };

  const handleImportToCanvas = async () => {
    if (!selectedDatabase || tables.length === 0) return;
    setIsIntrospecting(true);
    setErrorMessage('');
    try {
      const chosenList =
        selectedTableKeys.size > 0 && selectedTableKeys.size < tables.length
          ? Array.from(selectedTableKeys)
          : null;

      const data = await mssqlApi.introspect(connection, selectedDatabase, chosenList);
      const laidOutTables = autoLayoutTables(data.tables || [], data.relations || []);

      importSchema({
        tables: laidOutTables,
        relations: data.relations || [],
        dialect: 'tsql',
        mode: importMode,
      });

      window.requestAnimationFrame(() => {
        fitView({ duration: 320, padding: 0.2 });
      });
    } catch (error) {
      setErrorMessage(error.message || 'Tablolar diyagrama aktarılamadı.');
    } finally {
      setIsIntrospecting(false);
    }
  };

  const handleOpenApplyModal = () => {
    setApplyResult(null);
    setApplyError('');
    setIsApplyModalOpen(true);
  };

  const handleExecuteApplySchema = async () => {
    if (!selectedDatabase || canvasTables.length === 0) return;
    setIsApplyingSchema(true);
    setApplyError('');
    setApplyResult(null);
    try {
      const result = await mssqlApi.applySchema(
        connection,
        selectedDatabase,
        canvasTables,
        canvasRelations
      );
      setApplyResult(result);
      await fetchTables(connection, selectedDatabase);
    } catch (error) {
      setApplyError(error.message || 'Şema SQL Server üzerine uygulanamadı.');
    } finally {
      setIsApplyingSchema(false);
    }
  };

  const isSystemDbSelected = SYSTEM_DB_NAMES.has(String(selectedDatabase || '').toLowerCase());
  const userDatabases = databases.filter((d) => !d.isSystem);
  const systemDatabases = databases.filter((d) => d.isSystem);

  return (
    <>
      <aside
        aria-label="MSSQL Veritabanı Gezgini"
        className="flex w-[272px] shrink-0 flex-col border-r border-relata-border-subtle bg-relata-surface-panel"
      >
        {/* Lacivert (#0a1128) Başlık Şeridi */}
        <div className="flex items-center justify-between border-b border-relata-dark-grid/60 bg-relata-navy px-3.5 py-2.5 text-relata-white">
          <div className="flex min-w-0 items-center gap-2">
            <Server className="h-4 w-4 shrink-0 text-relata-eyebrow" aria-hidden="true" />
            <div className="min-w-0">
              <p className="truncate text-xs font-bold tracking-tight">MSSQL Gezgini</p>
              <div className="flex items-center gap-1.5 text-[10px] text-relata-white/75">
                <span
                  className={[
                    'h-1.5 w-1.5 rounded-full',
                    databases.length > 0 ? 'bg-callout-tip-border' : 'bg-relata-red-light',
                  ].join(' ')}
                />
                <span className="truncate font-mono">
                  {serverLabel || connection.server} ({connection.authType === 'sql' ? 'SQL' : 'Win'})
                </span>
              </div>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            title="MSSQL panelini kapat"
            aria-label="MSSQL panelini kapat"
            className="rounded p-1 text-relata-white/75 transition-colors hover:bg-relata-dark-canvas hover:text-relata-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-relata-blue"
          >
            <X className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
        </div>

        {/* Bağlantı Ayarları Açılır Bölümü */}
        <div className="border-b border-relata-border-subtle bg-relata-white px-3 py-2">
          <button
            type="button"
            onClick={() => setShowConnForm((prev) => !prev)}
            className="flex w-full items-center justify-between text-xs font-semibold text-relata-text-primary hover:text-relata-blue focus-visible:outline-none"
          >
            <span className="inline-flex items-center gap-1.5">
              <Settings2 className="h-3.5 w-3.5 text-relata-blue" aria-hidden="true" />
              <span>Sunucu Bağlantı Ayarları</span>
            </span>
            {showConnForm ? (
              <ChevronDown className="h-3.5 w-3.5" aria-hidden="true" />
            ) : (
              <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
            )}
          </button>

          {showConnForm ? (
            <form onSubmit={handleApplyConnection} className="mt-2.5 space-y-2 border-t border-relata-border-subtle pt-2.5">
              <div>
                <label className="block text-[10px] font-semibold uppercase text-relata-text-secondary">
                  Sunucu (Server)
                </label>
                <input
                  type="text"
                  value={draftConn.server}
                  onChange={(e) => setDraftConn((prev) => ({ ...prev, server: e.target.value }))}
                  placeholder="localhost veya .\SQLEXPRESS"
                  className={`${INPUT_CLASS} mt-1 font-mono`}
                />
              </div>

              <div>
                <label className="block text-[10px] font-semibold uppercase text-relata-text-secondary">
                  Kimlik Doğrulama
                </label>
                <select
                  value={draftConn.authType}
                  onChange={(e) => setDraftConn((prev) => ({ ...prev, authType: e.target.value }))}
                  className={`${INPUT_CLASS} mt-1`}
                >
                  <option value="windows">Windows Authentication</option>
                  <option value="sql">SQL Server Authentication</option>
                </select>
              </div>

              {draftConn.authType === 'sql' ? (
                <div className="grid grid-cols-2 gap-1.5">
                  <input
                    type="text"
                    value={draftConn.user}
                    onChange={(e) => setDraftConn((prev) => ({ ...prev, user: e.target.value }))}
                    placeholder="Kullanıcı (ör. sa)"
                    className={INPUT_CLASS}
                  />
                  <input
                    type="password"
                    value={draftConn.password}
                    onChange={(e) => setDraftConn((prev) => ({ ...prev, password: e.target.value }))}
                    placeholder="Şifre"
                    className={INPUT_CLASS}
                  />
                </div>
              ) : null}

              <Button type="submit" variant="primary" size="sm" fullWidth disabled={isLoadingDbs}>
                {isLoadingDbs ? 'Bağlanıyor...' : 'Bağlan ve Listele'}
              </Button>
            </form>
          ) : null}
        </div>

        {/* Veritabanı Seçici + Yeni Veritabanı */}
        <div className="border-b border-relata-border-subtle bg-relata-white p-3">
          <div className="flex items-center justify-between gap-2">
            <label
              htmlFor="mssql-db-select"
              className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-relata-text-secondary"
            >
              <Database className="h-3.5 w-3.5 text-relata-blue" aria-hidden="true" />
              <span>Veritabanı</span>
            </label>

            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={() => setShowCreateDb((prev) => !prev)}
                title="Yeni SQL Server veritabanı oluştur"
                aria-label="Yeni veritabanı oluştur"
                className="inline-flex items-center gap-0.5 rounded border border-relata-border-subtle px-1.5 py-0.5 text-[10px] font-semibold text-relata-blue transition-colors hover:border-relata-blue hover:bg-callout-info-bg"
              >
                <Plus className="h-3 w-3" aria-hidden="true" />
                <span>Yeni DB</span>
              </button>
              <button
                type="button"
                onClick={() => fetchDatabases(connection)}
                title="Veritabanlarını yenile"
                aria-label="Veritabanlarını yenile"
                className="rounded p-1 text-relata-text-secondary hover:bg-relata-surface-hover hover:text-relata-text-primary"
              >
                <RefreshCw
                  className={`h-3.5 w-3.5 ${isLoadingDbs || isLoadingTables ? 'animate-spin' : ''}`}
                  aria-hidden="true"
                />
              </button>
            </div>
          </div>

          <select
            id="mssql-db-select"
            value={selectedDatabase}
            onChange={(e) => onChangeDatabase(e.target.value)}
            disabled={isLoadingDbs || databases.length === 0}
            className={`${INPUT_CLASS} mt-1.5 font-mono font-semibold`}
          >
            {databases.length === 0 ? <option value="">Veritabanı bulunamadı</option> : null}
            {userDatabases.length > 0 ? (
              <optgroup label="Veritabanlarınız">
                {userDatabases.map((db) => (
                  <option key={db.name} value={db.name}>
                    {db.name}
                  </option>
                ))}
              </optgroup>
            ) : null}
            {systemDatabases.length > 0 ? (
              <optgroup label="Sistem Veritabanları">
                {systemDatabases.map((db) => (
                  <option key={db.name} value={db.name}>
                    {db.name}
                  </option>
                ))}
              </optgroup>
            ) : null}
          </select>

          {showCreateDb ? (
            <form onSubmit={handleCreateDatabase} className="mt-2 flex items-center gap-1.5">
              <input
                type="text"
                value={newDbName}
                onChange={(e) => setNewDbName(e.target.value)}
                placeholder="Örn: MagazaDB"
                aria-label="Yeni veritabanı adı"
                className={`${INPUT_CLASS} font-mono`}
                required
              />
              <Button type="submit" variant="primary" size="sm" disabled={isCreatingDb}>
                {isCreatingDb ? '...' : 'Kur'}
              </Button>
            </form>
          ) : null}
        </div>

        {/* Hata Bildirimi */}
        {errorMessage ? (
          <div className="p-3 pb-0">
            <Callout variant="danger" title="Bağlantı / Okuma Hatası">
              {errorMessage}
            </Callout>
          </div>
        ) : null}

        {/* Nesne Sekmeleri ve Listesi (Tablolar / Views / Prosedürler) */}
        <div className="flex min-h-0 flex-1 flex-col p-3">
          <div className="mb-2 grid grid-cols-3 gap-1 rounded-md border border-relata-border-subtle bg-relata-white p-0.5">
            {[
              { id: 'tables', label: `Tablo (${tables.length})` },
              { id: 'views', label: `View (${views.length})` },
              { id: 'procs', label: `Proc (${procedures.length})` },
            ].map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveObjectTab(tab.id)}
                className={[
                  'rounded py-1 text-[10px] font-semibold transition-colors',
                  activeObjectTab === tab.id
                    ? 'bg-relata-blue text-relata-white'
                    : 'text-relata-text-secondary hover:text-relata-text-primary',
                ].join(' ')}
              >
                {tab.label}
              </button>
            ))}
          </div>

          {activeObjectTab === 'tables' && tables.length > 0 ? (
            <div className="mb-1.5 flex items-center justify-end">
              <button
                type="button"
                onClick={handleToggleAll}
                className="text-[11px] font-medium text-relata-blue hover:underline"
              >
                {selectedTableKeys.size === tables.length ? 'Seçimi Kaldır' : 'Tümünü Seç'}
              </button>
            </div>
          ) : null}

          <div className="flex-1 space-y-1.5 overflow-y-auto pr-0.5">
            {isLoadingTables ? (
              <p className="py-6 text-center text-xs text-relata-text-secondary">
                Veritabanı nesneleri yükleniyor...
              </p>
            ) : activeObjectTab === 'tables' ? (
              tables.length === 0 ? (
                <div className="rounded-lg border border-relata-border-subtle bg-relata-white p-3 text-center text-xs text-relata-text-secondary">
                  Bu veritabanında kullanıcı tablosu bulunamadı. Tuvaldeki tasarımı aşağıdan uygulayabilirsiniz.
                </div>
              ) : (
                tables.map((tbl) => {
                  const checked = selectedTableKeys.has(tbl.fullName);
                  return (
                    <div
                      key={tbl.fullName}
                      className={[
                        'flex items-center justify-between gap-1.5 rounded-lg border px-2.5 py-2 transition-colors',
                        checked
                          ? 'border-relata-blue/50 bg-relata-white'
                          : 'border-relata-border-subtle bg-relata-white/70',
                      ].join(' ')}
                    >
                      <label className="flex min-w-0 flex-1 cursor-pointer items-center gap-2">
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() => toggleTableSelection(tbl.fullName)}
                          className="h-3.5 w-3.5 rounded border-relata-border-default text-relata-blue focus:ring-relata-blue"
                        />
                        <Table2 className="h-3.5 w-3.5 shrink-0 text-relata-navy" aria-hidden="true" />
                        <div className="min-w-0">
                          <p className="truncate font-mono text-xs font-semibold text-relata-text-primary">
                            {tbl.schema === 'dbo' ? tbl.name : tbl.fullName}
                          </p>
                          <p className="font-mono text-[10px] text-relata-text-secondary">
                            {tbl.rowCount} satır
                          </p>
                        </div>
                      </label>

                      <button
                        type="button"
                        onClick={() =>
                          onOpenTableData({
                            database: selectedDatabase,
                            schema: tbl.schema,
                            table: tbl.name,
                          })
                        }
                        title={`${tbl.name} verilerini görüntüle / düzenle`}
                        className="inline-flex shrink-0 items-center gap-1 rounded-md border border-relata-border-default bg-relata-surface-panel px-2 py-1 text-[11px] font-medium text-relata-text-primary transition-colors hover:border-relata-blue hover:bg-callout-info-bg hover:text-relata-blue focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-relata-blue"
                      >
                        <Eye className="h-3 w-3" aria-hidden="true" />
                        <span>Veri</span>
                      </button>
                    </div>
                  );
                })
              )
            ) : activeObjectTab === 'views' ? (
              views.length === 0 ? (
                <div className="rounded-lg border border-relata-border-subtle bg-relata-white p-3 text-center text-xs text-relata-text-secondary">
                  Bu veritabanında kullanıcı View nesnesi bulunmuyor.
                </div>
              ) : (
                views.map((v) => (
                  <div
                    key={v.fullName}
                    className="flex items-center justify-between gap-1.5 rounded-lg border border-relata-border-subtle bg-relata-white px-2.5 py-2"
                  >
                    <div className="flex min-w-0 items-center gap-2">
                      <Eye className="h-3.5 w-3.5 shrink-0 text-relata-blue" aria-hidden="true" />
                      <div className="min-w-0">
                        <p className="truncate font-mono text-xs font-semibold text-relata-text-primary">
                          {v.schema === 'dbo' ? v.name : v.fullName}
                        </p>
                        <p className="font-mono text-[10px] text-relata-text-secondary">VIEW</p>
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() =>
                        onOpenObject?.({
                          database: selectedDatabase,
                          schema: v.schema,
                          name: v.name,
                          kind: 'view',
                        })
                      }
                      className="inline-flex shrink-0 items-center gap-1 rounded-md border border-relata-border-default bg-relata-surface-panel px-2 py-1 text-[11px] font-medium text-relata-text-primary transition-colors hover:border-relata-blue hover:bg-callout-info-bg hover:text-relata-blue"
                    >
                      <FileCode2 className="h-3 w-3" aria-hidden="true" />
                      <span>İncele</span>
                    </button>
                  </div>
                ))
              )
            ) : procedures.length === 0 ? (
              <div className="rounded-lg border border-relata-border-subtle bg-relata-white p-3 text-center text-xs text-relata-text-secondary">
                Bu veritabanında Stored Procedure bulunmuyor.
              </div>
            ) : (
              procedures.map((p) => (
                <div
                  key={p.fullName}
                  className="flex items-center justify-between gap-1.5 rounded-lg border border-relata-border-subtle bg-relata-white px-2.5 py-2"
                >
                  <div className="flex min-w-0 items-center gap-2">
                    <FileCode2 className="h-3.5 w-3.5 shrink-0 text-relata-navy" aria-hidden="true" />
                    <div className="min-w-0">
                      <p className="truncate font-mono text-xs font-semibold text-relata-text-primary">
                        {p.schema === 'dbo' ? p.name : p.fullName}
                      </p>
                      <p className="font-mono text-[10px] text-relata-text-secondary">
                        {p.paramCount > 0 ? `${p.paramCount} parametre` : 'parametresiz'}
                      </p>
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() =>
                      onOpenObject?.({
                        database: selectedDatabase,
                        schema: p.schema,
                        name: p.name,
                        kind: 'procedure',
                      })
                    }
                    className="inline-flex shrink-0 items-center gap-1 rounded-md border border-relata-border-default bg-relata-surface-panel px-2 py-1 text-[11px] font-medium text-relata-text-primary transition-colors hover:border-relata-blue hover:bg-callout-info-bg hover:text-relata-blue"
                  >
                    <FileCode2 className="h-3 w-3" aria-hidden="true" />
                    <span>İncele</span>
                  </button>
                </div>
              ))
            )}
          </div>
        </div>

        {/* Alt Aktarım & Senkronizasyon Kontrolleri */}
        <div className="space-y-2 border-t border-relata-border-subtle bg-relata-white p-3">
          <div className="grid grid-cols-2 gap-1 rounded-md border border-relata-border-subtle bg-relata-surface-panel p-0.5">
            {[
              { id: 'replace', label: 'Tuvali Yenile' },
              { id: 'merge', label: 'Tuvale Ekle' },
            ].map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setImportMode(opt.id)}
                className={[
                  'rounded py-1 text-[11px] font-semibold transition-colors',
                  importMode === opt.id
                    ? 'bg-relata-blue text-relata-white'
                    : 'text-relata-text-secondary hover:text-relata-text-primary',
                ].join(' ')}
              >
                {opt.label}
              </button>
            ))}
          </div>

          <Button
            variant="primary"
            size="md"
            fullWidth
            disabled={isIntrospecting || tables.length === 0}
            onClick={handleImportToCanvas}
          >
            <ArrowDownToLine className="h-4 w-4" aria-hidden="true" />
            <span>
              {isIntrospecting
                ? 'Aktarılıyor...'
                : selectedTableKeys.size > 0 && selectedTableKeys.size < tables.length
                  ? `Seçili ${selectedTableKeys.size} Tabloyu Getir`
                  : 'Tabloları Diyagrama Getir'}
            </span>
          </Button>

          <div className="grid grid-cols-2 gap-1.5">
            <Button
              variant="secondary"
              size="sm"
              disabled={!selectedDatabase}
              onClick={onOpenSchemaDiff}
            >
              <GitCompareArrows className="h-3.5 w-3.5 text-relata-blue" aria-hidden="true" />
              <span>Şema Diff</span>
            </Button>

            <Button
              variant="secondary"
              size="sm"
              disabled={!selectedDatabase || isSystemDbSelected || canvasTables.length === 0}
              onClick={handleOpenApplyModal}
            >
              <Upload className="h-3.5 w-3.5 text-relata-blue" aria-hidden="true" />
              <span>SQL&apos;e Uygula</span>
            </Button>
          </div>

          <Button
            variant="secondary"
            size="sm"
            fullWidth
            disabled={!selectedDatabase}
            onClick={onOpenQueryConsole}
          >
            <Terminal className="h-3.5 w-3.5 text-relata-navy" aria-hidden="true" />
            <span>SQL Sorgu Konsolu</span>
          </Button>

          {isSystemDbSelected ? (
            <p className="text-center text-[10px] text-relata-text-secondary">
              Sistem veritabanlarına şema uygulanamaz.
            </p>
          ) : null}
        </div>
      </aside>

      {/* Tuval Şemasını SQL Server'a Uygulama Onay Modalı */}
      <Modal
        isOpen={isApplyModalOpen}
        onClose={() => setIsApplyModalOpen(false)}
        title={`Şemayı "${selectedDatabase}" Veritabanına Uygula`}
        description="Tuvaldeki tablolar, yeni kolonlar ve yabancı anahtarlar gerçek SQL Server veritabanınıza aktarılır."
        size="lg"
        footer={
          <>
            <Button variant="secondary" onClick={() => setIsApplyModalOpen(false)}>
              {applyResult ? 'Kapat' : 'İptal'}
            </Button>
            {!applyResult ? (
              <Button
                variant="primary"
                onClick={handleExecuteApplySchema}
                disabled={isApplyingSchema}
              >
                <Upload className="h-4 w-4" aria-hidden="true" />
                <span>{isApplyingSchema ? 'Uygulanıyor...' : "SQL Server'a Uygula"}</span>
              </Button>
            ) : null}
          </>
        }
      >
        <div className="space-y-4">
          {!applyResult ? (
            <Callout variant="info" title="Güvenli Şema Senkronizasyonu">
              <span className="font-mono font-semibold">{selectedDatabase}</span> veritabanına{' '}
              <span className="font-semibold">{canvasTables.length} tablo</span> ve{' '}
              <span className="font-semibold">{canvasRelations.length} ilişki</span> kontrol
              edilerek eksik tablolar (`CREATE TABLE`), yeni kolonlar (`ALTER TABLE ADD`) ve
              yabancı anahtarlar tek transaction içinde uygulanır. Mevcut tablolar veya veriler
              silinmez.
            </Callout>
          ) : null}

          {applyError ? (
            <Callout variant="danger" title="Şema Uygulama Hatası">
              {applyError}
            </Callout>
          ) : null}

          {applyResult ? (
            <div className="space-y-3">
              <Callout variant="tip" title="SQL Server Güncellendi">
                Oluşturulan tablo: <strong>{applyResult.createdTables?.length || 0}</strong> ·
                Eklenen kolon: <strong>{applyResult.addedColumns?.length || 0}</strong> ·
                Eklenen FK kısıtı: <strong>{applyResult.addedConstraints?.length || 0}</strong> ·
                Değişmeyen tablo: <strong>{applyResult.skippedTables?.length || 0}</strong>
              </Callout>

              {applyResult.executedSql ? (
                <div className="max-h-60 overflow-auto rounded-lg border border-relata-dark-grid bg-relata-navy p-3 font-mono text-[11px] leading-relaxed text-relata-white">
                  <pre>{applyResult.executedSql}</pre>
                </div>
              ) : (
                <p className="text-xs text-relata-text-secondary">
                  Tüm tuval tabloları ve kolonları zaten hedef veritabanında mevcut olduğu için ek DDL
                  çalıştırılmadı.
                </p>
              )}
            </div>
          ) : null}
        </div>
      </Modal>
    </>
  );
}
