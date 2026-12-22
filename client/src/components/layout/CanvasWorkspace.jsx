import { Layers, Moon, Sparkles, Sun } from 'lucide-react';
import { Badge, Button, Callout } from '../ui/index.js';

/**
 * Açık (#f8fafc) ve koyu (#0b1a33 / #3b5478) grid destekli boş diyagram çalışma alanı.
 * @param {object} props
 * @param {'light'|'dark'} props.canvasTheme
 * @param {() => void} props.onToggleTheme
 * @param {() => void} props.onOpenDesignModal
 * @param {() => void} props.onOpenSqlDrawer
 */
export function CanvasWorkspace({ canvasTheme, onToggleTheme, onOpenDesignModal, onOpenSqlDrawer }) {
  const isDark = canvasTheme === 'dark';

  return (
    <main
      aria-label="ER Diyagram Çalışma Alanı"
      className="relata-canvas-grid relative flex flex-1 items-center justify-center overflow-hidden p-6 transition-colors duration-200"
    >
      <div
        className={[
          'w-full max-w-lg rounded-xl border p-6 shadow-lg transition-colors duration-200',
          isDark
            ? 'border-relata-dark-grid bg-relata-navy text-relata-white'
            : 'border-relata-border-subtle bg-relata-white text-relata-text-body',
        ].join(' ')}
      >
        <div className="flex items-start justify-between gap-3">
          <div>
            <span
              className={[
                'inline-block text-[11px] font-semibold uppercase tracking-wider',
                isDark ? 'text-relata-eyebrow' : 'text-relata-blue',
              ].join(' ')}
            >
              Faz 1 · Editör Kabuğu
            </span>
            <h1
              className={[
                'mt-1 text-lg font-bold tracking-tight',
                isDark ? 'text-relata-white' : 'text-relata-text-primary',
              ].join(' ')}
            >
              Görsel Şema Tuvali Hazır
            </h1>
          </div>

          <div className="flex items-center gap-1.5">
            <Badge variant={isDark ? 'eyebrow' : 'info'}>
              {isDark ? 'Koyu Canvas' : 'Açık Canvas'}
            </Badge>
          </div>
        </div>

        <p
          className={[
            'mt-2 text-sm leading-relaxed',
            isDark ? 'text-relata-white/80' : 'text-relata-text-secondary',
          ].join(' ')}
        >
          Bu çalışma alanı açık tema (<code className="font-mono text-xs">#f8fafc</code>) ile koyu canvas
          stili (<code className="font-mono text-xs">#0b1a33</code> zemin,{' '}
          <code className="font-mono text-xs">#3b5478</code> grid) arasında anında geçiş yapar. Faz 2 ile
          birlikte sürükle-bırak tablo düğümleri ve mavi (<code className="font-mono text-xs">#2563eb</code>)
          ilişki bağlantıları burada çalışacak.
        </p>

        <div className="mt-4">
          <Callout variant="info" title="Anlamsal Renk Kuralı Aktif">
            Seçim ve odaklanma işlemleri mavi (<code>#2563eb</code>); birincil aksiyonlar, tehlike ve kritik
            doğrulama uyarıları kırmızı (<code>#dc2626</code>) ile gösterilir.
          </Callout>
        </div>

        <div className="mt-5 flex flex-wrap items-center gap-2.5">
          <Button variant="primary" size="md" onClick={onOpenSqlDrawer}>
            <Layers className="h-4 w-4" aria-hidden="true" />
            <span>SQL Çekmecesini Aç</span>
          </Button>

          <Button variant="secondary" size="md" onClick={onOpenDesignModal}>
            <Sparkles className="h-4 w-4 text-relata-blue" aria-hidden="true" />
            <span>UI Bileşenlerini İncele</span>
          </Button>

          <Button variant="secondary" size="md" onClick={onToggleTheme}>
            {isDark ? (
              <>
                <Sun className="h-4 w-4 text-relata-red-light" aria-hidden="true" />
                <span>Açık Temaya Geç</span>
              </>
            ) : (
              <>
                <Moon className="h-4 w-4 text-relata-navy" aria-hidden="true" />
                <span>Koyu Temaya Geç</span>
              </>
            )}
          </Button>
        </div>
      </div>

      <div
        className={[
          'pointer-events-none absolute bottom-3 left-4 flex items-center gap-2 rounded-md border px-2.5 py-1 text-[11px] font-mono',
          isDark
            ? 'border-relata-dark-grid bg-relata-navy/90 text-relata-white/80'
            : 'border-relata-border-subtle bg-relata-white/95 text-relata-text-secondary',
        ].join(' ')}
      >
        <span>Tema: {isDark ? '#0b1a33 / #3b5478' : '#f8fafc / #e5e7eb'}</span>
      </div>
    </main>
  );
}
