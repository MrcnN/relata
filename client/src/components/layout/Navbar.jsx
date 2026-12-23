import {
  ArrowLeft,
  Check,
  Code2,
  Database,
  FolderInput,
  History,
  Loader2,
  LogOut,
  Moon,
  PanelRight,
  Save,
  Share2,
  Sun,
} from 'lucide-react';
import { useAuthStore } from '../../store/useAuthStore.js';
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
  onOpenSnapshots,
  onOpenShare,
  onSaveProject,
  onBackToDashboard,
}) {
  const theme = useSchemaStore((state) => state.theme);
  const dialect = useSchemaStore((state) => state.dialect);
  const projectName = useSchemaStore((state) => state.projectName);
  const isDirty = useSchemaStore((state) => state.isDirty);
  const isSavingToDb = useSchemaStore((state) => state.isSavingToDb);
  const toggleTheme = useSchemaStore((state) => state.toggleTheme);

  const logout = useAuthStore((state) => state.logout);
  const clearActiveProject = useSchemaStore((state) => state.clearActiveProject);

  const isDarkCanvas = theme === 'dark';

  const handleLogout = () => {
    clearActiveProject();
    logout();
  };

  return (
    <header className="flex h-14 shrink-0 items-center justify-between gap-3 border-b border-relata-dark-grid/60 bg-relata-navy px-4 text-relata-white">
      <div className="flex min-w-0 flex-1 items-center gap-2.5 overflow-hidden">
        <button
          type="button"
          onClick={onBackToDashboard}
          title="Projelerim ekranına dön"
          className="inline-flex h-8 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-md border border-relata-dark-grid bg-relata-dark-canvas px-2.5 text-xs font-medium text-relata-white/90 transition-colors hover:border-relata-blue hover:text-relata-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-relata-blue"
        >
          <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
          <span className="hidden sm:inline">Projelerim</span>
        </button>

        <div className="flex min-w-0 items-center gap-2.5">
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
            <p className="max-w-[140px] truncate text-[11px] text-relata-white/75 2xl:max-w-[200px]">
              {projectName || 'Adsız Proje'}
            </p>
          </div>
        </div>

        <div className="hidden h-5 w-px shrink-0 bg-relata-dark-grid/60 lg:block" aria-hidden="true" />

        <div className="hidden min-w-0 items-center gap-2 whitespace-nowrap lg:flex">
          <Badge variant="eyebrow">
            {dialect === 'mysql' ? 'MySQL' : dialect === 'tsql' ? 'T-SQL' : 'PostgreSQL'}
          </Badge>
          {isSavingToDb ? (
            <span className="inline-flex items-center gap-1 truncate text-xs text-relata-white/80">
              <Loader2 className="h-3.5 w-3.5 shrink-0 animate-spin text-relata-blue" aria-hidden="true" />
              <span>Kaydediliyor...</span>
            </span>
          ) : isDirty ? (
            <span className="truncate text-xs text-callout-warning-bg">Değişiklikler bekliyor</span>
          ) : (
            <span className="inline-flex items-center gap-1 truncate text-xs text-callout-tip-bg">
              <Check className="h-3.5 w-3.5 shrink-0 text-callout-tip-border" aria-hidden="true" />
              <span>SQL Server güncel</span>
            </span>
          )}
        </div>
      </div>

      <div className="flex shrink-0 items-center gap-1.5 xl:gap-2">
        <button
          type="button"
          onClick={onOpenSnapshots}
          title="Sürüm Geçmişi (Snapshots)"
          aria-label="Sürüm Geçmişi"
          className="inline-flex h-8 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-md border border-relata-dark-grid bg-relata-dark-canvas px-2.5 text-xs font-medium text-relata-white/90 transition-colors hover:border-relata-blue hover:text-relata-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-relata-blue"
        >
          <History className="h-3.5 w-3.5 text-relata-eyebrow" aria-hidden="true" />
          <span className="hidden 2xl:inline">Sürümler</span>
        </button>

        <button
          type="button"
          onClick={onOpenShare}
          title="Salt-okunur paylaşım bağlantısı"
          aria-label="Projeyi Paylaş"
          className="inline-flex h-8 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-md border border-relata-dark-grid bg-relata-dark-canvas px-2.5 text-xs font-medium text-relata-white/90 transition-colors hover:border-relata-blue hover:text-relata-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-relata-blue"
        >
          <Share2 className="h-3.5 w-3.5 text-relata-eyebrow" aria-hidden="true" />
          <span className="hidden 2xl:inline">Paylaş</span>
        </button>

        <button
          type="button"
          onClick={onOpenImportExport}
          title="JSON / SQL İçe veya Dışa Aktar"
          aria-label="JSON / SQL İçe veya Dışa Aktar"
          className="hidden h-8 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-md border border-relata-dark-grid bg-relata-dark-canvas px-2.5 text-xs font-medium text-relata-white/90 transition-colors hover:border-relata-blue hover:text-relata-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-relata-blue md:inline-flex"
        >
          <FolderInput className="h-3.5 w-3.5 text-relata-eyebrow" aria-hidden="true" />
          <span className="hidden xl:inline">İçe / Dışa</span>
          <span className="hidden 2xl:inline"> Aktar</span>
        </button>

        <button
          type="button"
          onClick={onSaveProject}
          disabled={isSavingToDb}
          title="SQL Server'a Kaydet (Ctrl+S)"
          className="hidden h-8 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-md border border-relata-dark-grid bg-relata-dark-canvas px-2.5 text-xs font-medium text-relata-white/90 transition-colors hover:border-relata-blue hover:text-relata-white disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-relata-blue md:inline-flex"
        >
          <Save className="h-3.5 w-3.5 text-relata-eyebrow" aria-hidden="true" />
          <span>Kaydet</span>
        </button>

        <button
          type="button"
          onClick={toggleTheme}
          aria-pressed={isDarkCanvas}
          aria-label={isDarkCanvas ? 'Açık canvas temasına geç' : 'Koyu canvas temasına geç'}
          title={isDarkCanvas ? 'Açık canvas temasına geç' : 'Koyu canvas temasına geç'}
          className="inline-flex h-8 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-md border border-relata-dark-grid bg-relata-dark-canvas px-2.5 text-xs font-medium text-relata-white transition-colors hover:border-relata-blue focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-relata-blue"
        >
          {isDarkCanvas ? (
            <>
              <Sun className="h-3.5 w-3.5 text-relata-eyebrow" aria-hidden="true" />
              <span className="hidden 2xl:inline">Açık Canvas</span>
            </>
          ) : (
            <>
              <Moon className="h-3.5 w-3.5 text-relata-white/85" aria-hidden="true" />
              <span className="hidden 2xl:inline">Koyu Canvas</span>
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

        <button
          type="button"
          onClick={handleLogout}
          title="Çıkış Yap"
          aria-label="Çıkış Yap"
          className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-md border border-relata-dark-grid bg-relata-dark-canvas text-relata-white/80 transition-colors hover:border-relata-blue hover:text-relata-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-relata-blue"
        >
          <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
        </button>
      </div>
    </header>
  );
}
