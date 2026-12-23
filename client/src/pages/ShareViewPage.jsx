import {
  Background,
  BackgroundVariant,
  Controls,
  MiniMap,
  ReactFlow,
  ReactFlowProvider,
} from '@xyflow/react';
import { ArrowLeft, Code2, Database, Eye, Loader2, Moon, Sun } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { RelationEdge } from '../components/canvas/RelationEdge.jsx';
import { RelationMarkers } from '../components/canvas/RelationMarkers.jsx';
import { TableNode } from '../components/canvas/TableNode.jsx';
import { SqlPreviewDrawer } from '../components/sql/SqlPreviewDrawer.jsx';
import { Badge, Button, Callout } from '../components/ui/index.js';
import { shareApi } from '../services/apiClient.js';
import { TABLE_ACCENT_MAP } from '../store/schemaConstants.js';
import { useSchemaStore } from '../store/useSchemaStore.js';

const NODE_TYPES = { tableNode: TableNode };
const EDGE_TYPES = { relationEdge: RelationEdge };

function resolveHandleSides(sourceTable, targetTable, relation) {
  if (!sourceTable || !targetTable) {
    return {
      sourceHandle: `${relation.sourceColumnId}:right`,
      targetHandle: `${relation.targetColumnId}:left`,
    };
  }
  const dx = targetTable.position.x - sourceTable.position.x;
  if (dx >= 120) {
    return {
      sourceHandle: `${relation.sourceColumnId}:right`,
      targetHandle: `${relation.targetColumnId}:left`,
    };
  }
  if (dx <= -120) {
    return {
      sourceHandle: `${relation.sourceColumnId}:left`,
      targetHandle: `${relation.targetColumnId}:right`,
    };
  }
  return {
    sourceHandle: `${relation.sourceColumnId}:right`,
    targetHandle: `${relation.targetColumnId}:right`,
  };
}

/**
 * Herkese açık salt-okunur ER Diyagram paylaşım sayfası (/share/:slug).
 */
export function ShareViewPage({ slug, onNavigateHome }) {
  const [project, setProject] = useState(null);
  const [dialect, setDialect] = useState('tsql');
  const [isLoading, setIsLoading] = useState(true);
  const [errorMessage, setErrorMessage] = useState('');
  const [isSqlOpen, setIsSqlOpen] = useState(false);

  const theme = useSchemaStore((state) => state.theme);
  const toggleTheme = useSchemaStore((state) => state.toggleTheme);
  const isDark = theme === 'dark';

  useEffect(() => {
    let active = true;
    setIsLoading(true);
    setErrorMessage('');

    shareApi
      .getPublic(slug)
      .then((data) => {
        if (!active) return;
        setProject(data.project);
        setDialect(data.project?.dialect || 'tsql');
      })
      .catch((error) => {
        if (!active) return;
        setErrorMessage(error.message || 'Paylaşılan şema yüklenemedi.');
      })
      .finally(() => {
        if (active) setIsLoading(false);
      });

    return () => {
      active = false;
    };
  }, [slug]);

  const tables = project?.schemaJson?.tables || [];
  const relations = project?.schemaJson?.relations || [];

  const nodes = useMemo(
    () =>
      tables.map((table) => ({
        id: table.id,
        type: 'tableNode',
        position: table.position,
        selectable: false,
        draggable: false,
        data: { table, readOnly: true },
      })),
    [tables]
  );

  const edges = useMemo(() => {
    const tableMap = new Map(tables.map((t) => [t.id, t]));
    return relations.map((rel) => {
      const sourceTable = tableMap.get(rel.sourceTableId);
      const targetTable = tableMap.get(rel.targetTableId);
      const { sourceHandle, targetHandle } = resolveHandleSides(sourceTable, targetTable, rel);
      return {
        id: rel.id,
        type: 'relationEdge',
        source: rel.sourceTableId,
        target: rel.targetTableId,
        sourceHandle,
        targetHandle,
        selectable: false,
        data: { relation: rel },
      };
    });
  }, [tables, relations]);

  return (
    <div className="flex h-screen flex-col overflow-hidden bg-relata-surface-canvas text-relata-text-body">
      <header className="flex h-14 shrink-0 items-center justify-between border-b border-relata-dark-grid/60 bg-relata-navy px-4 text-relata-white">
        <div className="flex min-w-0 items-center gap-3">
          <button
            type="button"
            onClick={onNavigateHome}
            className="inline-flex h-8 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-md border border-relata-dark-grid bg-relata-dark-canvas px-2.5 text-xs font-medium text-relata-white/90 transition-colors hover:border-relata-blue hover:text-relata-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-relata-blue"
          >
            <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Relata&apos;ya Git</span>
          </button>

          <div className="flex items-center gap-2.5">
            <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-relata-red text-relata-white">
              <Database className="h-4 w-4" aria-hidden="true" />
            </div>
            <div className="min-w-0 leading-tight">
              <div className="flex items-center gap-2 whitespace-nowrap">
                <span className="truncate text-sm font-bold text-relata-white">
                  {project?.name || 'Paylaşılan Şema'}
                </span>
                <span className="inline-flex items-center gap-1 text-[10px] font-semibold uppercase tracking-wider text-relata-eyebrow">
                  <Eye className="h-3 w-3" aria-hidden="true" />
                  Salt-Okunur
                </span>
              </div>
              {project?.ownerName ? (
                <p className="text-[11px] text-relata-white/70">Paylaşan: {project.ownerName}</p>
              ) : null}
            </div>
          </div>
        </div>

        <div className="flex shrink-0 items-center gap-2">
          {project ? (
            <Badge variant="eyebrow">
              {dialect === 'mysql' ? 'MySQL' : dialect === 'tsql' ? 'T-SQL' : 'PostgreSQL'}
            </Badge>
          ) : null}

          <button
            type="button"
            onClick={toggleTheme}
            className="inline-flex h-8 items-center gap-1.5 whitespace-nowrap rounded-md border border-relata-dark-grid bg-relata-dark-canvas px-2.5 text-xs font-medium text-relata-white transition-colors hover:border-relata-blue focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-relata-blue"
          >
            {isDark ? (
              <>
                <Sun className="h-3.5 w-3.5 text-relata-eyebrow" aria-hidden="true" />
                <span className="hidden sm:inline">Açık Canvas</span>
              </>
            ) : (
              <>
                <Moon className="h-3.5 w-3.5" aria-hidden="true" />
                <span className="hidden sm:inline">Koyu Canvas</span>
              </>
            )}
          </button>

          {project ? (
            <Button variant="primary" size="sm" onClick={() => setIsSqlOpen(true)}>
              <Code2 className="h-3.5 w-3.5" aria-hidden="true" />
              <span>SQL Önizle / İndir</span>
            </Button>
          ) : null}
        </div>
      </header>

      {isLoading ? (
        <div className="flex flex-1 items-center justify-center bg-relata-dark-canvas text-relata-white">
          <div className="flex items-center gap-2.5 text-sm font-medium">
            <Loader2 className="h-5 w-5 animate-spin text-relata-eyebrow" aria-hidden="true" />
            <span>Paylaşılan şema yükleniyor...</span>
          </div>
        </div>
      ) : errorMessage ? (
        <div className="flex flex-1 items-center justify-center p-6">
          <div className="w-full max-w-md space-y-4 rounded-2xl border border-relata-border-subtle bg-relata-white p-6 shadow-lg">
            <Callout variant="danger" title="Paylaşılan Şema Bulunamadı">
              {errorMessage}
            </Callout>
            <Button variant="primary" fullWidth onClick={onNavigateHome}>
              Relata Ana Sayfasına Dön
            </Button>
          </div>
        </div>
      ) : (
        <ReactFlowProvider>
          <main className="relative flex-1 overflow-hidden">
            <RelationMarkers />
            <ReactFlow
              nodes={nodes}
              edges={edges}
              nodeTypes={NODE_TYPES}
              edgeTypes={EDGE_TYPES}
              nodesDraggable={false}
              nodesConnectable={false}
              elementsSelectable={false}
              fitView
              fitViewOptions={{ padding: 0.2 }}
              minZoom={0.25}
              maxZoom={2}
              proOptions={{ hideAttribution: true }}
            >
              <Background
                variant={BackgroundVariant.Lines}
                gap={24}
                size={1}
                color={isDark ? '#3b5478' : '#e5e7eb'}
                bgColor={isDark ? '#0b1a33' : '#f8fafc'}
              />
              <Controls showInteractive={false} />
              <MiniMap
                position="bottom-right"
                pannable
                zoomable
                bgColor={isDark ? '#0a1128' : '#ffffff'}
                maskColor={isDark ? 'rgba(11, 26, 51, 0.72)' : 'rgba(248, 250, 252, 0.72)'}
                nodeColor={(node) => TABLE_ACCENT_MAP[node.data?.table?.accent]?.hex || '#0a1128'}
              />
            </ReactFlow>

            <div
              className={[
                'pointer-events-none absolute bottom-3 left-4 z-10 flex items-center gap-2 rounded-md border px-2.5 py-1 font-mono text-[11px]',
                isDark
                  ? 'border-relata-dark-grid bg-relata-navy/90 text-relata-white/80'
                  : 'border-relata-border-subtle bg-relata-white/95 text-relata-text-secondary',
              ].join(' ')}
            >
              <span>Salt-Okunur Görünüm</span>
              <span>·</span>
              <span>
                {tables.length} tablo · {relations.length} ilişki
              </span>
            </div>
          </main>
        </ReactFlowProvider>
      )}

      {project ? (
        <SqlPreviewDrawer
          isOpen={isSqlOpen}
          onClose={() => setIsSqlOpen(false)}
          overrideTables={tables}
          overrideRelations={relations}
          overrideDialect={dialect}
          onOverrideDialectChange={setDialect}
        />
      ) : null}
    </div>
  );
}
