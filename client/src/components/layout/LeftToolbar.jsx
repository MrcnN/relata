import {
  Database,
  FileCode2,
  FolderInput,
  GitBranch,
  LayoutGrid,
  MousePointer2,
  ShieldCheck,
  Table2,
  Terminal,
} from 'lucide-react';

/**
 * Sol dikey araç çubuğu (#0a1128).
 * MSSQL Gezgini aç/kapa, tablo ekleme, otomatik yerleşim, içe/dışa aktarma, doğrulama ve SQL çekmecesi kısayolları içerir.
 */
export function LeftToolbar({
  isMssqlOpen,
  onToggleMssql,
  onOpenQueryConsole,
  onAddTable,
  onAutoLayout,
  onOpenImportExport,
  onOpenSqlDrawer,
  onOpenDiagnostics,
  onSelectMode,
}) {
  return (
    <aside
      aria-label="Diyagram araç çubuğu"
      className="flex w-14 shrink-0 flex-col items-center justify-between border-r border-relata-dark-grid/60 bg-relata-navy py-3"
    >
      <nav className="flex flex-col items-center gap-2">
        <button
          type="button"
          onClick={onToggleMssql}
          aria-pressed={isMssqlOpen}
          title="MSSQL Veritabanı Gezgini"
          aria-label="MSSQL Veritabanı Gezgini"
          className={[
            'flex h-10 w-10 flex-col items-center justify-center rounded-lg border text-[9px] font-bold tracking-tight transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-relata-blue focus-visible:ring-offset-2 focus-visible:ring-offset-relata-navy',
            isMssqlOpen
              ? 'border-relata-blue bg-relata-blue text-relata-white shadow-sm'
              : 'border-transparent text-relata-white/80 hover:border-relata-dark-grid hover:bg-relata-dark-canvas hover:text-relata-white',
          ].join(' ')}
        >
          <Database className="h-3.5 w-3.5" aria-hidden="true" />
          <span className="mt-0.5 leading-none">MSSQL</span>
        </button>

        <button
          type="button"
          onClick={onOpenQueryConsole}
          title="SQL Server Sorgu Konsolu"
          aria-label="SQL Server Sorgu Konsolu"
          className="flex h-9 w-9 items-center justify-center rounded-lg border border-transparent text-relata-white/80 transition-colors hover:border-relata-dark-grid hover:bg-relata-dark-canvas hover:text-relata-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-relata-blue"
        >
          <Terminal className="h-4 w-4" aria-hidden="true" />
        </button>

        <div className="my-0.5 h-px w-7 bg-relata-dark-grid/60" aria-hidden="true" />

        <button
          type="button"
          onClick={onSelectMode}
          title="Seçim ve Gezinme"
          aria-label="Seçim ve Gezinme"
          className="flex h-9 w-9 items-center justify-center rounded-lg border border-transparent text-relata-white/80 transition-colors hover:border-relata-dark-grid hover:bg-relata-dark-canvas hover:text-relata-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-relata-blue"
        >
          <MousePointer2 className="h-4 w-4" aria-hidden="true" />
        </button>

        <button
          type="button"
          onClick={onAddTable}
          title="Yeni Tablo Ekle"
          aria-label="Yeni Tablo Ekle"
          className="flex h-9 w-9 items-center justify-center rounded-lg border border-transparent text-relata-white/80 transition-colors hover:border-relata-dark-grid hover:bg-relata-dark-canvas hover:text-relata-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-relata-blue"
        >
          <Table2 className="h-4 w-4" aria-hidden="true" />
        </button>

        <button
          type="button"
          onClick={onAutoLayout}
          title="Otomatik Yerleşim"
          aria-label="Otomatik Yerleşim"
          className="flex h-9 w-9 items-center justify-center rounded-lg border border-transparent text-relata-white/80 transition-colors hover:border-relata-dark-grid hover:bg-relata-dark-canvas hover:text-relata-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-relata-blue"
        >
          <LayoutGrid className="h-4 w-4" aria-hidden="true" />
        </button>

        <div
          title="Kolon tutamaçlarını sürükleyerek ilişki çizebilirsiniz"
          className="flex h-9 w-9 items-center justify-center rounded-lg text-relata-white/45"
        >
          <GitBranch className="h-4 w-4" aria-hidden="true" />
        </div>
      </nav>

      <div className="flex flex-col items-center gap-2 border-t border-relata-dark-grid/60 pt-3">
        <button
          type="button"
          onClick={onOpenImportExport}
          title="JSON / SQL İçe veya Dışa Aktar"
          aria-label="JSON / SQL İçe veya Dışa Aktar"
          className="flex h-9 w-9 items-center justify-center rounded-lg border border-transparent text-relata-white/80 transition-colors hover:border-relata-dark-grid hover:bg-relata-dark-canvas hover:text-relata-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-relata-blue"
        >
          <FolderInput className="h-4 w-4" aria-hidden="true" />
        </button>

        <button
          type="button"
          onClick={onOpenDiagnostics}
          title="Şema Doğrulama Panelini Aç"
          aria-label="Şema Doğrulama Panelini Aç"
          className="flex h-9 w-9 items-center justify-center rounded-lg border border-transparent text-relata-white/80 transition-colors hover:border-relata-dark-grid hover:bg-relata-dark-canvas hover:text-relata-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-relata-blue"
        >
          <ShieldCheck className="h-4 w-4" aria-hidden="true" />
        </button>

        <button
          type="button"
          onClick={onOpenSqlDrawer}
          title="Canlı SQL Önizleme"
          aria-label="Canlı SQL Önizleme"
          className="flex h-9 w-9 items-center justify-center rounded-lg border border-transparent text-relata-white/80 transition-colors hover:border-relata-dark-grid hover:bg-relata-dark-canvas hover:text-relata-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-relata-blue"
        >
          <FileCode2 className="h-4 w-4" aria-hidden="true" />
        </button>
      </div>
    </aside>
  );
}
