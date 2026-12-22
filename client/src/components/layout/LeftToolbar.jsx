import {
  FileCode2,
  GitBranch,
  LayoutGrid,
  MousePointer2,
  ShieldCheck,
  Table2,
} from 'lucide-react';

const TOOLBAR_ITEMS = [
  { id: 'select', label: 'Seçim Aracı', Icon: MousePointer2 },
  { id: 'table', label: 'Tablo Ekle (Faz 2)', Icon: Table2 },
  { id: 'relation', label: 'İlişki Çiz (Faz 2)', Icon: GitBranch },
  { id: 'layout', label: 'Otomatik Yerleşim (Faz 2)', Icon: LayoutGrid },
];

/**
 * Sol dikey araç çubuğu (#0a1128). Aktif araç seçimi anlamsal mavi (#2563eb) ile vurgulanır.
 * @param {object} props
 * @param {string} props.activeTool
 * @param {(toolId: string) => void} props.onSelectTool
 * @param {() => void} props.onOpenSqlDrawer
 * @param {() => void} props.onOpenDiagnostics
 */
export function LeftToolbar({ activeTool, onSelectTool, onOpenSqlDrawer, onOpenDiagnostics }) {
  return (
    <aside
      aria-label="Diyagram araç çubuğu"
      className="flex w-14 shrink-0 flex-col items-center justify-between border-r border-relata-dark-grid/60 bg-relata-navy py-3"
    >
      <nav className="flex flex-col items-center gap-2">
        {TOOLBAR_ITEMS.map(({ id, label, Icon }) => {
          const isActive = activeTool === id;

          return (
            <button
              key={id}
              type="button"
              onClick={() => onSelectTool(id)}
              title={label}
              aria-label={label}
              aria-pressed={isActive}
              className={[
                'flex h-9 w-9 items-center justify-center rounded-lg border transition-colors',
                'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-relata-blue focus-visible:ring-offset-2 focus-visible:ring-offset-relata-navy',
                isActive
                  ? 'border-relata-blue bg-relata-blue text-relata-white shadow-sm'
                  : 'border-transparent text-relata-white/75 hover:border-relata-dark-grid hover:bg-relata-dark-canvas hover:text-relata-white',
              ].join(' ')}
            >
              <Icon className="h-4 w-4" aria-hidden="true" />
            </button>
          );
        })}
      </nav>

      <div className="flex flex-col items-center gap-2 border-t border-relata-dark-grid/60 pt-3">
        <button
          type="button"
          onClick={onOpenDiagnostics}
          title="Şema Doğrulama Panelini Aç"
          aria-label="Şema Doğrulama Panelini Aç"
          className="flex h-9 w-9 items-center justify-center rounded-lg border border-transparent text-relata-white/75 transition-colors hover:border-relata-dark-grid hover:bg-relata-dark-canvas hover:text-relata-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-relata-blue"
        >
          <ShieldCheck className="h-4 w-4" aria-hidden="true" />
        </button>

        <button
          type="button"
          onClick={onOpenSqlDrawer}
          title="Canlı SQL Önizleme"
          aria-label="Canlı SQL Önizleme"
          className="flex h-9 w-9 items-center justify-center rounded-lg border border-transparent text-relata-white/75 transition-colors hover:border-relata-dark-grid hover:bg-relata-dark-canvas hover:text-relata-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-relata-blue"
        >
          <FileCode2 className="h-4 w-4" aria-hidden="true" />
        </button>
      </div>
    </aside>
  );
}
