import { Check, Code2, Database, FolderInput, Moon, PanelRight, Save, Sun } from 'lucide-react';
import { useSchemaStore } from '../../store/useSchemaStore.js';
import { Badge, Button } from '../ui/index.js';

/**
 * Uygulama üst gezinme çubuğu (#0a1128).
 */
export function Navbar({
  isInspectorOpen,
  onToggleInspector,
  onOpenSqlDrawer,
  onOpenImportExport,
  onSaveDraft,
  saveStatusVisible,
}) {
  const theme = useSchemaStore((state) => state.theme);
  const dialect = useSchemaStore((state) => state.dialect);
  const toggleTheme = useSchemaStore((state) => state.toggleTheme);

  const isDarkCanvas = theme === 'dark';

  return (
    <header className="flex h-14 shrink-0 items-center justify-between border-b border-relata-dark-grid/60 bg-relata-navy px-4 text-relata-white">
      <div className="flex min-w-0 items-center gap-3">
        <div className="flex items-center gap-2.5">
          <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-relata-red text-relata-white shadow-sm">
            <Database className="h-4 w-4" aria-hidden="true" />
          </div>
          <div className="min-w-0 leading-tight">
            <div className="flex items-center gap-2 whitespace-nowrap">
              <span className="text-sm font-bold tracking-tight text-relata-white">Relata</span>
              <span className="text-[10px] font-semibold uppercase tracking-wider text-relata-eyebrow">
                ER Stüdyo
              </span>
            </div>
            <p className="truncate text-[11px] text-relata-white/70">Adsız Şema Taslağı</p>
          </div>
        </div>

        <div className="hidden h-5 w-px bg-relata-dark-grid/60 lg:block" aria-hidden="true" />

        <div className="hidden items-center gap-2 whitespace-nowrap lg:flex">
          <Badge variant="eyebrow">
            {dialect === 'mysql' ? 'MySQL' : dialect === 'tsql' ? 'T-SQL' : 'PostgreSQL'}
          </Badge>
          {saveStatusVisible ? (
            <span className="inline-flex items-center gap-1 text-xs text-callout-tip-bg">
              <Check className="h-3.5 w-3.5 text-callout-tip-border" aria-hidden="true" />
              <span>Taslak kaydedildi</span>
            </span>
          ) : (
            <span className="text-xs text-relata-white/65">Otomatik Taslak Kaydı</span>
          )}
        </div>
      </div>

      <div className="flex shrink-0 items-center gap-2">
        <button
          type="button"
          onClick={onOpenImportExport}
          title="JSON / SQL İçe veya Dışa Aktar"
          className="hidden h-8 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-md border border-relata-dark-grid bg-relata-dark-canvas px-2.5 text-xs font-medium text-relata-white/90 transition-colors hover:border-relata-blue hover:text-relata-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-relata-blue md:inline-flex"
        >
          <FolderInput className="h-3.5 w-3.5 text-relata-eyebrow" aria-hidden="true" />
          <span>İçe / Dışa Aktar</span>
        </button>

        <button
          type="button"
          onClick={onSaveDraft}
          title="Taslağı Kaydet (Ctrl+S)"
          className="hidden h-8 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-md border border-relata-dark-grid bg-relata-dark-canvas px-2.5 text-xs font-medium text-relata-white/90 transition-colors hover:border-relata-blue hover:text-relata-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-relata-blue md:inline-flex"
        >
          <Save className="h-3.5 w-3.5 text-relata-eyebrow" aria-hidden="true" />
          <span>Kaydet</span>
        </button>

        <button
          type="button"
          onClick={toggleTheme}
          aria-pressed={isDarkCanvas}
          title={isDarkCanvas ? 'Açık canvas temasına geç' : 'Koyu canvas temasına geç'}
          className="inline-flex h-8 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-md border border-relata-dark-grid bg-relata-dark-canvas px-2.5 text-xs font-medium text-relata-white transition-colors hover:border-relata-blue focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-relata-blue"
        >
          {isDarkCanvas ? (
            <>
              <Sun className="h-3.5 w-3.5 text-relata-eyebrow" aria-hidden="true" />
              <span className="hidden md:inline">Açık Canvas</span>
            </>
          ) : (
            <>
              <Moon className="h-3.5 w-3.5 text-relata-white/85" aria-hidden="true" />
              <span className="hidden md:inline">Koyu Canvas</span>
            </>
          )}
        </button>

        <button
          type="button"
          onClick={onToggleInspector}
          aria-pressed={isInspectorOpen}
          title="Sağ Inspector panelini aç/kapat"
          className={[
            'inline-flex h-8 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-md border px-2.5 text-xs font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-relata-blue',
            isInspectorOpen
              ? 'border-relata-blue bg-relata-blue text-relata-white'
              : 'border-relata-dark-grid bg-relata-dark-canvas text-relata-white/85 hover:border-relata-blue',
          ].join(' ')}
        >
          <PanelRight className="h-3.5 w-3.5" aria-hidden="true" />
          <span className="hidden lg:inline">Inspector</span>
        </button>

        <button
          type="button"
          onClick={onOpenSqlDrawer}
          className="inline-flex h-8 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-md border border-relata-dark-grid bg-relata-dark-canvas px-2.5 text-xs font-medium text-relata-white transition-colors hover:border-relata-blue focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-relata-blue"
        >
          <Code2 className="h-3.5 w-3.5" aria-hidden="true" />
          <span className="hidden md:inline">SQL Önizle</span>
        </button>

        <Button
          variant="primary"
          size="sm"
          onClick={onOpenSqlDrawer}
          className="shrink-0 focus-visible:ring-offset-relata-navy"
        >
          <span>SQL Dışa Aktar</span>
        </Button>
      </div>
    </header>
  );
}
