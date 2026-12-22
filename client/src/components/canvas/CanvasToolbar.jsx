import { useReactFlow } from '@xyflow/react';
import {
  LayoutGrid,
  Map as MapIcon,
  Maximize2,
  Plus,
  Redo2,
  RotateCcw,
  Undo2,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { useSchemaStore } from '../../store/useSchemaStore.js';

/**
 * Tuval üstü yüzer araç çubuğu: Yeni Tablo, Otomatik Yerleşim, Yakınlaştır/Sığdır, Minimap ve Undo/Redo.
 */
export function CanvasToolbar({ onEnsureInspectorOpen }) {
  const { zoomIn, zoomOut, fitView, screenToFlowPosition } = useReactFlow();

  const theme = useSchemaStore((state) => state.theme);
  const isMinimapOpen = useSchemaStore((state) => state.isMinimapOpen);
  const canUndo = useSchemaStore((state) => state.past.length > 0);
  const canRedo = useSchemaStore((state) => state.future.length > 0);
  const addTable = useSchemaStore((state) => state.addTable);
  const applyAutoLayout = useSchemaStore((state) => state.applyAutoLayout);
  const toggleMinimap = useSchemaStore((state) => state.toggleMinimap);
  const undo = useSchemaStore((state) => state.undo);
  const redo = useSchemaStore((state) => state.redo);
  const resetToSampleSchema = useSchemaStore((state) => state.resetToSampleSchema);

  const isDark = theme === 'dark';

  const containerClass = isDark
    ? 'border-relata-dark-grid bg-relata-navy/95 text-relata-white shadow-xl'
    : 'border-relata-border-subtle bg-relata-white/95 text-relata-text-body shadow-md';

  const btnClass = isDark
    ? 'text-relata-white/85 hover:bg-relata-dark-canvas hover:text-relata-white disabled:opacity-35'
    : 'text-relata-text-body hover:bg-relata-surface-hover hover:text-relata-text-primary disabled:opacity-35';

  const dividerClass = isDark ? 'bg-relata-dark-grid/70' : 'bg-relata-border-subtle';

  const handleAddTable = () => {
    const center = screenToFlowPosition({
      x: window.innerWidth * 0.45,
      y: window.innerHeight * 0.45,
    });
    addTable({
      x: Math.round(center.x - 130),
      y: Math.round(center.y - 80),
    });
    if (onEnsureInspectorOpen) {
      onEnsureInspectorOpen();
    }
  };

  const handleAutoLayout = () => {
    applyAutoLayout();
    window.requestAnimationFrame(() => {
      fitView({ duration: 280, padding: 0.2 });
    });
  };

  return (
    <div
      role="toolbar"
      aria-label="Canvas kontrol çubuğu"
      className={[
        'absolute left-4 top-4 z-20 flex flex-wrap items-center gap-1 rounded-xl border px-2 py-1.5 backdrop-blur-sm',
        containerClass,
      ].join(' ')}
    >
      <button
        type="button"
        onClick={handleAddTable}
        className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-relata-red px-2.5 text-xs font-medium text-relata-white transition-colors hover:bg-relata-red-dark focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-relata-blue"
      >
        <Plus className="h-3.5 w-3.5" aria-hidden="true" />
        <span>Yeni Tablo</span>
      </button>

      <div className={`mx-1 h-5 w-px ${dividerClass}`} aria-hidden="true" />

      <button
        type="button"
        onClick={undo}
        disabled={!canUndo}
        title="Geri Al (Ctrl+Z)"
        aria-label="Geri Al"
        className={`inline-flex h-8 w-8 items-center justify-center rounded-lg transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-relata-blue ${btnClass}`}
      >
        <Undo2 className="h-4 w-4" aria-hidden="true" />
      </button>

      <button
        type="button"
        onClick={redo}
        disabled={!canRedo}
        title="İleri Al (Ctrl+Shift+Z)"
        aria-label="İleri Al"
        className={`inline-flex h-8 w-8 items-center justify-center rounded-lg transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-relata-blue ${btnClass}`}
      >
        <Redo2 className="h-4 w-4" aria-hidden="true" />
      </button>

      <div className={`mx-1 h-5 w-px ${dividerClass}`} aria-hidden="true" />

      <button
        type="button"
        onClick={handleAutoLayout}
        title="Tabloları otomatik düzenle"
        className={`inline-flex h-8 items-center gap-1.5 rounded-lg px-2 text-xs font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-relata-blue ${btnClass}`}
      >
        <LayoutGrid className="h-3.5 w-3.5 text-relata-blue" aria-hidden="true" />
        <span className="hidden sm:inline">Otomatik Yerleşim</span>
      </button>

      <div className={`mx-1 h-5 w-px ${dividerClass}`} aria-hidden="true" />

      <button
        type="button"
        onClick={() => zoomIn({ duration: 180 })}
        title="Yakınlaştır"
        aria-label="Yakınlaştır"
        className={`inline-flex h-8 w-8 items-center justify-center rounded-lg transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-relata-blue ${btnClass}`}
      >
        <ZoomIn className="h-4 w-4" aria-hidden="true" />
      </button>

      <button
        type="button"
        onClick={() => zoomOut({ duration: 180 })}
        title="Uzaklaştır"
        aria-label="Uzaklaştır"
        className={`inline-flex h-8 w-8 items-center justify-center rounded-lg transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-relata-blue ${btnClass}`}
      >
        <ZoomOut className="h-4 w-4" aria-hidden="true" />
      </button>

      <button
        type="button"
        onClick={() => fitView({ duration: 250, padding: 0.2 })}
        title="Ekrana Sığdır"
        aria-label="Ekrana Sığdır"
        className={`inline-flex h-8 w-8 items-center justify-center rounded-lg transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-relata-blue ${btnClass}`}
      >
        <Maximize2 className="h-4 w-4" aria-hidden="true" />
      </button>

      <button
        type="button"
        onClick={toggleMinimap}
        aria-pressed={isMinimapOpen}
        title="Mini Haritayı Aç/Kapat"
        aria-label="Mini Haritayı Aç/Kapat"
        className={[
          'inline-flex h-8 items-center gap-1 rounded-lg px-2 text-xs font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-relata-blue',
          isMinimapOpen
            ? 'bg-relata-blue text-relata-white'
            : btnClass,
        ].join(' ')}
      >
        <MapIcon className="h-3.5 w-3.5" aria-hidden="true" />
        <span className="hidden md:inline">Minimap</span>
      </button>

      <button
        type="button"
        onClick={() => {
          resetToSampleSchema();
          window.requestAnimationFrame(() => fitView({ duration: 250, padding: 0.2 }));
        }}
        title="Örnek şemaya sıfırla"
        aria-label="Örnek şemaya sıfırla"
        className={`inline-flex h-8 w-8 items-center justify-center rounded-lg transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-relata-blue ${btnClass}`}
      >
        <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
      </button>
    </div>
  );
}
