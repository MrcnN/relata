import {
  Background,
  BackgroundVariant,
  ConnectionMode,
  MiniMap,
  ReactFlow,
} from '@xyflow/react';
import { useCallback, useMemo, useRef } from 'react';
import { Plus, RotateCcw } from 'lucide-react';
import { TABLE_ACCENT_MAP } from '../../store/schemaConstants.js';
import { useSchemaStore } from '../../store/useSchemaStore.js';
import { Button } from '../ui/index.js';
import { CanvasToolbar } from './CanvasToolbar.jsx';
import { RelationEdge } from './RelationEdge.jsx';
import { RelationMarkers } from './RelationMarkers.jsx';
import { TableNode } from './TableNode.jsx';

const NODE_TYPES = {
  tableNode: TableNode,
};

const EDGE_TYPES = {
  relationEdge: RelationEdge,
};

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
 * React Flow tabanlı etkileşimli ER Diyagram çalışma alanı.
 */
export function DiagramCanvas({ onRequestDeleteTable, onOpenInspector }) {
  const dragStartTablesRef = useRef(null);

  const tables = useSchemaStore((state) => state.tables);
  const relations = useSchemaStore((state) => state.relations);
  const selectedId = useSchemaStore((state) => state.selectedId);
  const selectedType = useSchemaStore((state) => state.selectedType);
  const theme = useSchemaStore((state) => state.theme);
  const isMinimapOpen = useSchemaStore((state) => state.isMinimapOpen);

  const setSelected = useSchemaStore((state) => state.setSelected);
  const clearSelection = useSchemaStore((state) => state.clearSelection);
  const updateTablePositionsLive = useSchemaStore((state) => state.updateTablePositionsLive);
  const commitTableDragHistory = useSchemaStore((state) => state.commitTableDragHistory);
  const addRelation = useSchemaStore((state) => state.addRelation);
  const addTable = useSchemaStore((state) => state.addTable);
  const resetToSampleSchema = useSchemaStore((state) => state.resetToSampleSchema);

  const isDark = theme === 'dark';

  const nodes = useMemo(
    () =>
      tables.map((table) => ({
        id: table.id,
        type: 'tableNode',
        position: table.position,
        selected: selectedType === 'table' && selectedId === table.id,
        data: {
          table,
          onRequestDelete: onRequestDeleteTable,
        },
      })),
    [tables, selectedId, selectedType, onRequestDeleteTable]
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
        selected: selectedType === 'relation' && selectedId === rel.id,
        data: { relation: rel },
      };
    });
  }, [tables, relations, selectedId, selectedType]);

  const handleNodesChange = useCallback(
    (changes) => {
      const positionMap = new Map();
      for (const change of changes) {
        if (change.type === 'position' && change.position) {
          positionMap.set(change.id, change.position);
        }
      }
      if (positionMap.size > 0) {
        updateTablePositionsLive(positionMap);
      }
    },
    [updateTablePositionsLive]
  );

  const handleNodeDragStart = useCallback(() => {
    const current = useSchemaStore.getState().tables;
    dragStartTablesRef.current = current.map((table) => ({
      ...table,
      position: { ...table.position },
      columns: table.columns.map((col) => ({ ...col })),
    }));
  }, []);

  const handleNodeDragStop = useCallback(() => {
    if (!dragStartTablesRef.current) return;
    commitTableDragHistory(dragStartTablesRef.current);
    dragStartTablesRef.current = null;
  }, [commitTableDragHistory]);

  const handleConnect = useCallback(
    (params) => {
      const sourceColumnId = params.sourceHandle?.split(':')[0];
      const targetColumnId = params.targetHandle?.split(':')[0];
      const createdId = addRelation({
        sourceTableId: params.source,
        sourceColumnId,
        targetTableId: params.target,
        targetColumnId,
      });
      if (createdId && onOpenInspector) {
        onOpenInspector();
      }
    },
    [addRelation, onOpenInspector]
  );

  return (
    <main aria-label="ER Diyagram Çalışma Alanı" className="relative flex-1 overflow-hidden">
      <RelationMarkers />

      <ReactFlow
        nodes={nodes}
        edges={edges}
        nodeTypes={NODE_TYPES}
        edgeTypes={EDGE_TYPES}
        connectionMode={ConnectionMode.Loose}
        connectionLineStyle={{ stroke: '#2563eb', strokeWidth: 2 }}
        onNodesChange={handleNodesChange}
        onNodeDragStart={handleNodeDragStart}
        onNodeDragStop={handleNodeDragStop}
        onConnect={handleConnect}
        onNodeClick={(_event, node) => {
          setSelected(node.id, 'table');
          if (onOpenInspector) onOpenInspector();
        }}
        onEdgeClick={(_event, edge) => {
          setSelected(edge.id, 'relation');
          if (onOpenInspector) onOpenInspector();
        }}
        onPaneClick={() => clearSelection()}
        deleteKeyCode={null}
        fitView
        fitViewOptions={{ padding: 0.25 }}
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

        {isMinimapOpen ? (
          <MiniMap
            position="bottom-right"
            pannable
            zoomable
            bgColor={isDark ? '#0a1128' : '#ffffff'}
            maskColor={isDark ? 'rgba(11, 26, 51, 0.72)' : 'rgba(248, 250, 252, 0.72)'}
            nodeColor={(node) => {
              if (node.selected) return '#2563eb';
              const accent = node.data?.table?.accent;
              return TABLE_ACCENT_MAP[accent]?.hex || '#0a1128';
            }}
            nodeStrokeColor={(node) => (node.selected ? '#2563eb' : '#d1d5db')}
            className={
              isDark
                ? '!rounded-xl !border !border-relata-dark-grid !shadow-xl'
                : '!rounded-xl !border !border-relata-border-subtle !shadow-md'
            }
          />
        ) : null}

        <CanvasToolbar onEnsureInspectorOpen={onOpenInspector} />
      </ReactFlow>

      {tables.length === 0 ? (
        <div className="pointer-events-none absolute inset-0 z-10 flex items-center justify-center p-6">
          <div
            className={[
              'pointer-events-auto max-w-sm rounded-xl border p-6 text-center shadow-lg',
              isDark
                ? 'border-relata-dark-grid bg-relata-navy text-relata-white'
                : 'border-relata-border-subtle bg-relata-white text-relata-text-body',
            ].join(' ')}
          >
            <h2
              className={[
                'text-base font-bold',
                isDark ? 'text-relata-white' : 'text-relata-text-primary',
              ].join(' ')}
            >
              Tuvalde Henüz Tablo Yok
            </h2>
            <p
              className={[
                'mt-1.5 text-xs leading-relaxed',
                isDark ? 'text-relata-white/75' : 'text-relata-text-secondary',
              ].join(' ')}
            >
              Yeni bir tablo ekleyerek sıfırdan başlayabilir veya örnek başlangıç şemasını
              yükleyebilirsiniz.
            </p>
            <div className="mt-4 flex flex-wrap justify-center gap-2">
              <Button variant="primary" size="sm" onClick={() => addTable({ x: 180, y: 140 })}>
                <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                <span>İlk Tabloyu Ekle</span>
              </Button>
              <Button variant="secondary" size="sm" onClick={resetToSampleSchema}>
                <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Örnek Şema Yükle</span>
              </Button>
            </div>
          </div>
        </div>
      ) : null}

      <div
        className={[
          'pointer-events-none absolute bottom-3 left-4 z-10 flex items-center gap-2 rounded-md border px-2.5 py-1 font-mono text-[11px]',
          isDark
            ? 'border-relata-dark-grid bg-relata-navy/90 text-relata-white/80'
            : 'border-relata-border-subtle bg-relata-white/95 text-relata-text-secondary',
        ].join(' ')}
      >
        <span>
          {tables.length} tablo · {relations.length} ilişki
        </span>
        <span aria-hidden="true">·</span>
        <span>{isDark ? '#0b1a33 / #3b5478' : '#f8fafc / #e5e7eb'}</span>
      </div>
    </main>
  );
}
