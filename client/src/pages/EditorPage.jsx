import { ReactFlowProvider } from '@xyflow/react';
import { Copy, Download } from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { DiagramCanvas } from '../components/canvas/DiagramCanvas.jsx';
import { InspectorPanel } from '../components/layout/InspectorPanel.jsx';
import { LeftToolbar } from '../components/layout/LeftToolbar.jsx';
import { Navbar } from '../components/layout/Navbar.jsx';
import { Button, Callout, Drawer, Modal } from '../components/ui/index.js';
import { useSchemaStore } from '../store/useSchemaStore.js';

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
 * Relata ana ER Diyagram editör sayfası.
 */
export function EditorPage() {
  const [inspectorTab, setInspectorTab] = useState('properties');
  const [isInspectorOpen, setIsInspectorOpen] = useState(true);
  const [isSqlDrawerOpen, setIsSqlDrawerOpen] = useState(false);
  const [pendingDeleteTable, setPendingDeleteTable] = useState(null);
  const [saveFeedback, setSaveFeedback] = useState(false);

  const dialect = useSchemaStore((state) => state.dialect);
  const relations = useSchemaStore((state) => state.relations);
  const setDialect = useSchemaStore((state) => state.setDialect);
  const addTable = useSchemaStore((state) => state.addTable);
  const applyAutoLayout = useSchemaStore((state) => state.applyAutoLayout);
  const deleteTable = useSchemaStore((state) => state.deleteTable);
  const saveDraftNow = useSchemaStore((state) => state.saveDraftNow);

  const triggerSave = useCallback(() => {
    const saved = saveDraftNow();
    if (saved) {
      setSaveFeedback(true);
    }
  }, [saveDraftNow]);

  useEffect(() => {
    if (!saveFeedback) return undefined;
    const timer = window.setTimeout(() => setSaveFeedback(false), 2000);
    return () => window.clearTimeout(timer);
  }, [saveFeedback]);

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

  const sampleSql =
    dialect === 'postgres'
      ? `-- Faz 3 motoru bağlandığında tuvaldeki tüm tablolardan canlı üretilecek\nCREATE TABLE "users" (\n  "id" UUID PRIMARY KEY,\n  "email" VARCHAR(255) NOT NULL UNIQUE,\n  "created_at" TIMESTAMPTZ NOT NULL DEFAULT NOW()\n);`
      : `-- Faz 3 motoru bağlandığında tuvaldeki tüm tablolardan canlı üretilecek\nCREATE TABLE \`users\` (\n  \`id\` CHAR(36) PRIMARY KEY,\n  \`email\` VARCHAR(255) NOT NULL UNIQUE,\n  \`created_at\` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP\n);`;

  return (
    <div className="flex h-screen flex-col overflow-hidden bg-relata-surface-canvas text-relata-text-body">
      <Navbar
        isInspectorOpen={isInspectorOpen}
        onToggleInspector={() => setIsInspectorOpen((prev) => !prev)}
        onOpenSqlDrawer={() => setIsSqlDrawerOpen(true)}
        onSaveDraft={triggerSave}
        saveStatusVisible={saveFeedback}
      />

      <div className="flex min-h-0 flex-1 overflow-hidden">
        <LeftToolbar
          onSelectMode={() => setIsInspectorOpen(true)}
          onAddTable={() => {
            addTable();
            setInspectorTab('properties');
            setIsInspectorOpen(true);
          }}
          onAutoLayout={applyAutoLayout}
          onOpenSqlDrawer={() => setIsSqlDrawerOpen(true)}
          onOpenDiagnostics={() => {
            setInspectorTab('diagnostics');
            setIsInspectorOpen(true);
          }}
        />

        <ReactFlowProvider>
          <DiagramCanvas
            onRequestDeleteTable={(table) => setPendingDeleteTable(table)}
            onOpenInspector={() => {
              setInspectorTab('properties');
              setIsInspectorOpen(true);
            }}
          />
        </ReactFlowProvider>

        {isInspectorOpen ? (
          <InspectorPanel
            activeTab={inspectorTab}
            onChangeTab={setInspectorTab}
            onClose={() => setIsInspectorOpen(false)}
            onRequestDeleteTable={(table) => setPendingDeleteTable(table)}
          />
        ) : null}
      </div>

      {/* Tablo Silme Onay Modalı */}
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

      {/* SQL Önizleme Çekmecesi */}
      <Drawer
        isOpen={isSqlDrawerOpen}
        onClose={() => setIsSqlDrawerOpen(false)}
        eyebrow="Canlı SQL Çıktısı"
        title="DDL Önizleme (Faz 3 Hazırlığı)"
        headerTone="navy"
        footer={
          <>
            <Button variant="secondary" onClick={() => setIsSqlDrawerOpen(false)}>
              Kapat
            </Button>
            <Button variant="secondary" disabled title="Faz 3 ile aktif olacak">
              <Copy className="h-4 w-4" aria-hidden="true" />
              <span>Kopyala</span>
            </Button>
            <Button variant="primary" disabled title="Faz 3 ile aktif olacak">
              <Download className="h-4 w-4" aria-hidden="true" />
              <span>.sql İndir</span>
            </Button>
          </>
        }
      >
        <div className="space-y-4">
          <div className="inline-flex rounded-lg border border-relata-border-subtle bg-relata-surface-panel p-1">
            {[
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

          <Callout variant="info" title="Motor Faz 3'te Bağlanıyor">
            Tuvaldeki tablo ve ilişkilerden tam DDL üretimi bir sonraki fazda eklenecektir.
          </Callout>

          <pre className="overflow-x-auto rounded-lg border border-relata-dark-grid bg-relata-navy p-4 font-mono text-xs leading-relaxed text-relata-white">
            <code>{sampleSql}</code>
          </pre>
        </div>
      </Drawer>
    </div>
  );
}
