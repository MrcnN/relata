import { ReactFlowProvider } from '@xyflow/react';
import { lazy, Suspense, useCallback, useEffect, useState } from 'react';
import { DiagramCanvas } from '../components/canvas/DiagramCanvas.jsx';
import { InspectorPanel } from '../components/layout/InspectorPanel.jsx';
import { LeftToolbar } from '../components/layout/LeftToolbar.jsx';
import { Navbar } from '../components/layout/Navbar.jsx';
import { MssqlExplorerPanel } from '../components/mssql/MssqlExplorerPanel.jsx';
import { Button, Callout, Modal } from '../components/ui/index.js';
import { useSchemaStore } from '../store/useSchemaStore.js';

const MssqlDataModal = lazy(() =>
  import('../components/mssql/MssqlDataModal.jsx').then((m) => ({ default: m.MssqlDataModal }))
);
const MssqlDiffModal = lazy(() =>
  import('../components/mssql/MssqlDiffModal.jsx').then((m) => ({ default: m.MssqlDiffModal }))
);
const MssqlObjectModal = lazy(() =>
  import('../components/mssql/MssqlObjectModal.jsx').then((m) => ({ default: m.MssqlObjectModal }))
);
const MssqlQueryModal = lazy(() =>
  import('../components/mssql/MssqlQueryModal.jsx').then((m) => ({ default: m.MssqlQueryModal }))
);
const ImportExportModal = lazy(() =>
  import('../components/sql/ImportExportModal.jsx').then((m) => ({
    default: m.ImportExportModal,
  }))
);
const ShareProjectModal = lazy(() =>
  import('../components/sql/ShareProjectModal.jsx').then((m) => ({
    default: m.ShareProjectModal,
  }))
);
const SnapshotsDrawer = lazy(() =>
  import('../components/sql/SnapshotsDrawer.jsx').then((m) => ({ default: m.SnapshotsDrawer }))
);
const SqlPreviewDrawer = lazy(() =>
  import('../components/sql/SqlPreviewDrawer.jsx').then((m) => ({
    default: m.SqlPreviewDrawer,
  }))
);

function isEditableElement(target) {
  if (!target || !(target instanceof HTMLElement)) return false;
  const tag = target.tagName;
  return (
    tag === 'INPUT' ||
    tag === 'TEXTAREA' ||
    tag === 'SELECT' ||
    target.isContentEditable
  );
}

/**
 * Relata ana ER Diyagram editör sayfası (SQL Server proje ve canlı MSSQL gezgini destekli).
 */
export function EditorPage({ onBackToDashboard, onPreviewShare }) {
  const [inspectorTab, setInspectorTab] = useState('properties');
  const [isInspectorOpen, setIsInspectorOpen] = useState(true);
  const [isMssqlOpen, setIsMssqlOpen] = useState(true);
  const [isSqlDrawerOpen, setIsSqlDrawerOpen] = useState(false);
  const [isImportExportOpen, setIsImportExportOpen] = useState(false);
  const [isSnapshotsOpen, setIsSnapshotsOpen] = useState(false);
  const [isShareModalOpen, setIsShareModalOpen] = useState(false);
  const [pendingDeleteTable, setPendingDeleteTable] = useState(null);

  const [mssqlConnection, setMssqlConnection] = useState({
    server: 'localhost',
    authType: 'windows',
    user: '',
    password: '',
  });
  const [selectedMssqlDb, setSelectedMssqlDb] = useState('');
  const [dataModalTarget, setDataModalTarget] = useState(null);
  const [objectModalTarget, setObjectModalTarget] = useState(null);
  const [isDiffModalOpen, setIsDiffModalOpen] = useState(false);
  const [isQueryModalOpen, setIsQueryModalOpen] = useState(false);
  const [queryInitialSql, setQueryInitialSql] = useState('');
  const [mssqlRefreshSignal, setMssqlRefreshSignal] = useState(0);

  const activeProjectId = useSchemaStore((state) => state.activeProjectId);
  const relations = useSchemaStore((state) => state.relations);
  const isDirty = useSchemaStore((state) => state.isDirty);
  const syncError = useSchemaStore((state) => state.syncError);
  const addTable = useSchemaStore((state) => state.addTable);
  const applyAutoLayout = useSchemaStore((state) => state.applyAutoLayout);
  const deleteTable = useSchemaStore((state) => state.deleteTable);
  const saveProjectToDb = useSchemaStore((state) => state.saveProjectToDb);

  const triggerSave = useCallback(async () => {
    await saveProjectToDb();
  }, [saveProjectToDb]);

  // Şema değişikliklerini 900ms debounce ile SQL Server'a otomatik kaydet
  useEffect(() => {
    if (!activeProjectId || !isDirty) return undefined;
    const timer = window.setTimeout(() => {
      saveProjectToDb();
    }, 900);
    return () => window.clearTimeout(timer);
  }, [activeProjectId, isDirty, saveProjectToDb]);

  const handleBackToDashboard = useCallback(async () => {
    if (useSchemaStore.getState().isDirty) {
      await saveProjectToDb();
    }
    onBackToDashboard();
  }, [saveProjectToDb, onBackToDashboard]);

  // Global klavye kısayolları: Ctrl/Cmd+Z, Ctrl/Cmd+Shift+Z, Ctrl/Cmd+S, Delete/Backspace
  useEffect(() => {
    const handleKeyDown = (event) => {
      const mod = event.ctrlKey || event.metaKey;

      if (mod && event.key.toLowerCase() === 's') {
        event.preventDefault();
        triggerSave();
        return;
      }

      if (isEditableElement(event.target)) return;

      if (mod && event.key.toLowerCase() === 'z') {
        event.preventDefault();
        if (event.shiftKey) {
          useSchemaStore.getState().redo();
        } else {
          useSchemaStore.getState().undo();
        }
        return;
      }

      if (mod && event.key.toLowerCase() === 'y') {
        event.preventDefault();
        useSchemaStore.getState().redo();
        return;
      }

      if (event.key === 'Delete' || event.key === 'Backspace') {
        const state = useSchemaStore.getState();
        if (!state.selectedId) return;
        event.preventDefault();

        if (state.selectedType === 'relation') {
          state.deleteRelation(state.selectedId);
        } else if (state.selectedType === 'table') {
          const targetTable = state.tables.find((t) => t.id === state.selectedId);
          if (targetTable) {
            setPendingDeleteTable(targetTable);
          }
        }
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [triggerSave]);

  const handleConfirmDeleteTable = () => {
    if (!pendingDeleteTable) return;
    deleteTable(pendingDeleteTable.id);
    setPendingDeleteTable(null);
  };

  const affectedRelationsCount = pendingDeleteTable
    ? relations.filter(
        (r) =>
          r.sourceTableId === pendingDeleteTable.id || r.targetTableId === pendingDeleteTable.id
      ).length
    : 0;

  return (
    <ReactFlowProvider>
      <div className="flex h-screen flex-col overflow-hidden bg-relata-surface-canvas text-relata-text-body">
        <Navbar
          isInspectorOpen={isInspectorOpen}
          onToggleInspector={() => setIsInspectorOpen((prev) => !prev)}
          onOpenSqlDrawer={() => setIsSqlDrawerOpen(true)}
          onOpenImportExport={() => setIsImportExportOpen(true)}
          onOpenSnapshots={() => setIsSnapshotsOpen(true)}
          onOpenShare={() => setIsShareModalOpen(true)}
          onSaveProject={triggerSave}
          onBackToDashboard={handleBackToDashboard}
        />

        {syncError ? (
          <div className="border-b border-callout-danger-border/40 bg-callout-danger-bg px-4 py-2 text-xs text-callout-danger-text">
            {syncError}
          </div>
        ) : null}

        <div className="flex min-h-0 flex-1 overflow-hidden">
          <LeftToolbar
            isMssqlOpen={isMssqlOpen}
            onToggleMssql={() => setIsMssqlOpen((prev) => !prev)}
            onOpenQueryConsole={() => {
              setQueryInitialSql('');
              setIsQueryModalOpen(true);
            }}
            onSelectMode={() => setIsInspectorOpen(true)}
            onAddTable={() => {
              addTable();
              setInspectorTab('properties');
              setIsInspectorOpen(true);
            }}
            onAutoLayout={applyAutoLayout}
            onOpenImportExport={() => setIsImportExportOpen(true)}
            onOpenSqlDrawer={() => setIsSqlDrawerOpen(true)}
            onOpenDiagnostics={() => {
              setInspectorTab('diagnostics');
              setIsInspectorOpen(true);
            }}
          />

          {isMssqlOpen ? (
            <MssqlExplorerPanel
              connection={mssqlConnection}
              onChangeConnection={setMssqlConnection}
              selectedDatabase={selectedMssqlDb}
              onChangeDatabase={setSelectedMssqlDb}
              refreshSignal={mssqlRefreshSignal}
              onOpenTableData={(target) => setDataModalTarget(target)}
              onOpenObject={(target) => setObjectModalTarget(target)}
              onOpenSchemaDiff={() => setIsDiffModalOpen(true)}
              onOpenQueryConsole={() => {
                setQueryInitialSql('');
                setIsQueryModalOpen(true);
              }}
              onClose={() => setIsMssqlOpen(false)}
            />
          ) : null}

          <DiagramCanvas
            onRequestDeleteTable={(table) => setPendingDeleteTable(table)}
            onOpenInspector={() => {
              setInspectorTab('properties');
              setIsInspectorOpen(true);
            }}
          />

          {isInspectorOpen ? (
            <InspectorPanel
              activeTab={inspectorTab}
              onChangeTab={setInspectorTab}
              onClose={() => setIsInspectorOpen(false)}
              onRequestDeleteTable={(table) => setPendingDeleteTable(table)}
            />
          ) : null}
        </div>

        <Modal
          isOpen={Boolean(pendingDeleteTable)}
          onClose={() => setPendingDeleteTable(null)}
          title="Tabloyu Sil"
          description="Bu işlem seçili tabloyu ve bağlı ilişkileri kaldırır (Ctrl+Z ile geri alınabilir)."
          size="sm"
          footer={
            <>
              <Button variant="secondary" onClick={() => setPendingDeleteTable(null)}>
                İptal
              </Button>
              <Button variant="primary" onClick={handleConfirmDeleteTable}>
                Evet, Tabloyu Sil
              </Button>
            </>
          }
        >
          <Callout variant="danger" title="Silme Onayı">
            <span className="font-mono font-semibold">{pendingDeleteTable?.name}</span> tablosu
            {affectedRelationsCount > 0
              ? ` ve bağlı ${affectedRelationsCount} ilişki`
              : ''}{' '}
            tuvalden kaldırılacak.
          </Callout>
        </Modal>

        <Suspense fallback={null}>
          {isSqlDrawerOpen ? (
            <SqlPreviewDrawer
              isOpen={isSqlDrawerOpen}
              onClose={() => setIsSqlDrawerOpen(false)}
              onOpenDiagnostics={() => {
                setInspectorTab('diagnostics');
                setIsInspectorOpen(true);
              }}
            />
          ) : null}

          {isImportExportOpen ? (
            <ImportExportModal
              isOpen={isImportExportOpen}
              onClose={() => setIsImportExportOpen(false)}
            />
          ) : null}

          {isSnapshotsOpen ? (
            <SnapshotsDrawer
              isOpen={isSnapshotsOpen}
              onClose={() => setIsSnapshotsOpen(false)}
            />
          ) : null}

          {isShareModalOpen ? (
            <ShareProjectModal
              isOpen={isShareModalOpen}
              onClose={() => setIsShareModalOpen(false)}
              onPreviewShare={onPreviewShare}
            />
          ) : null}

          {dataModalTarget ? (
            <MssqlDataModal
              isOpen={Boolean(dataModalTarget)}
              onClose={() => setDataModalTarget(null)}
              target={dataModalTarget}
              connection={mssqlConnection}
              onRowInserted={() => setMssqlRefreshSignal((n) => n + 1)}
            />
          ) : null}

          {isQueryModalOpen ? (
            <MssqlQueryModal
              isOpen={isQueryModalOpen}
              onClose={() => {
                setIsQueryModalOpen(false);
                setQueryInitialSql('');
              }}
              connection={mssqlConnection}
              selectedDatabase={selectedMssqlDb}
              onChangeDatabase={setSelectedMssqlDb}
              initialSqlText={queryInitialSql}
              onQueryExecuted={() => setMssqlRefreshSignal((n) => n + 1)}
            />
          ) : null}

          {objectModalTarget ? (
            <MssqlObjectModal
              isOpen={Boolean(objectModalTarget)}
              onClose={() => setObjectModalTarget(null)}
              target={objectModalTarget}
              connection={mssqlConnection}
              onOpenInQuery={(sampleSql) => {
                setQueryInitialSql(sampleSql);
                setIsQueryModalOpen(true);
              }}
            />
          ) : null}

          {isDiffModalOpen ? (
            <MssqlDiffModal
              isOpen={isDiffModalOpen}
              onClose={() => setIsDiffModalOpen(false)}
              connection={mssqlConnection}
              selectedDatabase={selectedMssqlDb}
              onSchemaSynchronized={() => setMssqlRefreshSignal((n) => n + 1)}
            />
          ) : null}
        </Suspense>
      </div>
    </ReactFlowProvider>
  );
}
