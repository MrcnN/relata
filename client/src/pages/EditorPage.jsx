import { useEffect, useState } from 'react';
import { Copy, Download, Trash2 } from 'lucide-react';
import { CanvasWorkspace } from '../components/layout/CanvasWorkspace.jsx';
import { InspectorPanel } from '../components/layout/InspectorPanel.jsx';
import { LeftToolbar } from '../components/layout/LeftToolbar.jsx';
import { Navbar } from '../components/layout/Navbar.jsx';
import { Badge, Button, Callout, Drawer, Modal } from '../components/ui/index.js';

const THEME_STORAGE_KEY = 'relata-canvas-theme';

function readInitialTheme() {
  try {
    const saved = window.localStorage.getItem(THEME_STORAGE_KEY);
    return saved === 'dark' ? 'dark' : 'light';
  } catch (error) {
    console.warn('Tema tercihi okunamadı, varsayılan açık tema kullanılıyor:', error);
    return 'light';
  }
}

function persistTheme(theme) {
  try {
    window.localStorage.setItem(THEME_STORAGE_KEY, theme);
  } catch (error) {
    console.warn('Tema tercihi kaydedilemedi:', error);
  }
}

/**
 * Relata editör kabuğu: Navbar (#0a1128), sol araç çubuğu, tema destekli tuval ve sağ Inspector.
 */
export function EditorPage() {
  const [canvasTheme, setCanvasTheme] = useState(readInitialTheme);
  const [activeTool, setActiveTool] = useState('select');
  const [inspectorTab, setInspectorTab] = useState('properties');
  const [isInspectorOpen, setIsInspectorOpen] = useState(true);
  const [isSqlDrawerOpen, setIsSqlDrawerOpen] = useState(false);
  const [isDesignModalOpen, setIsDesignModalOpen] = useState(false);
  const [sqlDialect, setSqlDialect] = useState('postgres');

  useEffect(() => {
    document.documentElement.setAttribute('data-canvas-theme', canvasTheme);
    persistTheme(canvasTheme);
  }, [canvasTheme]);

  const handleToggleTheme = () => {
    setCanvasTheme((prev) => (prev === 'dark' ? 'light' : 'dark'));
  };

  const handleOpenDiagnostics = () => {
    setInspectorTab('diagnostics');
    setIsInspectorOpen(true);
  };

  const sampleSql =
    sqlDialect === 'postgres'
      ? `-- Faz 3 motoru bağlandığında tuvalden canlı üretilecek\nCREATE TABLE "users" (\n  "id" UUID PRIMARY KEY,\n  "email" VARCHAR(255) NOT NULL UNIQUE,\n  "created_at" TIMESTAMPTZ NOT NULL DEFAULT NOW()\n);`
      : `-- Faz 3 motoru bağlandığında tuvalden canlı üretilecek\nCREATE TABLE \`users\` (\n  \`id\` CHAR(36) PRIMARY KEY,\n  \`email\` VARCHAR(255) NOT NULL UNIQUE,\n  \`created_at\` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP\n);`;

  return (
    <div className="flex h-screen flex-col overflow-hidden bg-relata-surface-canvas text-relata-text-body">
      <Navbar
        canvasTheme={canvasTheme}
        onToggleTheme={handleToggleTheme}
        isInspectorOpen={isInspectorOpen}
        onToggleInspector={() => setIsInspectorOpen((prev) => !prev)}
        onOpenSqlDrawer={() => setIsSqlDrawerOpen(true)}
        onOpenDesignModal={() => setIsDesignModalOpen(true)}
      />

      <div className="flex min-h-0 flex-1 overflow-hidden">
        <LeftToolbar
          activeTool={activeTool}
          onSelectTool={setActiveTool}
          onOpenSqlDrawer={() => setIsSqlDrawerOpen(true)}
          onOpenDiagnostics={handleOpenDiagnostics}
        />

        <CanvasWorkspace
          canvasTheme={canvasTheme}
          onToggleTheme={handleToggleTheme}
          onOpenDesignModal={() => setIsDesignModalOpen(true)}
          onOpenSqlDrawer={() => setIsSqlDrawerOpen(true)}
        />

        {isInspectorOpen ? (
          <InspectorPanel
            activeTab={inspectorTab}
            onChangeTab={setInspectorTab}
            onClose={() => setIsInspectorOpen(false)}
          />
        ) : null}
      </div>

      <Drawer
        isOpen={isSqlDrawerOpen}
        onClose={() => setIsSqlDrawerOpen(false)}
        eyebrow="Canlı SQL Çıktısı"
        title="DDL Önizleme (Taslak Kabuk)"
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
            ].map((dialect) => {
              const isSelected = sqlDialect === dialect.id;
              return (
                <button
                  key={dialect.id}
                  type="button"
                  onClick={() => setSqlDialect(dialect.id)}
                  className={[
                    'rounded-md px-3 py-1.5 text-xs font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-relata-blue',
                    isSelected
                      ? 'bg-relata-blue text-relata-white shadow-sm'
                      : 'text-relata-text-secondary hover:text-relata-text-primary',
                  ].join(' ')}
                >
                  {dialect.label}
                </button>
              );
            })}
          </div>

          <Callout variant="info" title="Önizleme Modu">
            Gerçek diyagram tablolarından otomatik SQL üretimi Faz 3&apos;te bu çekmeceye bağlanacaktır.
          </Callout>

          <pre className="overflow-x-auto rounded-lg border border-relata-dark-grid bg-relata-navy p-4 font-mono text-xs leading-relaxed text-relata-white">
            <code>{sampleSql}</code>
          </pre>
        </div>
      </Drawer>

      <Modal
        isOpen={isDesignModalOpen}
        onClose={() => setIsDesignModalOpen(false)}
        title="Relata Tasarım Sistemi Önizlemesi"
        description="Faz 1 temel UI bileşenleri ve renk paleti doğrulaması"
        size="lg"
        footer={
          <Button variant="primary" onClick={() => setIsDesignModalOpen(false)}>
            Tamam
          </Button>
        }
      >
        <div className="space-y-5">
          <div>
            <h3 className="text-xs font-semibold uppercase tracking-wider text-relata-text-secondary">
              Buton Varyantları
            </h3>
            <div className="mt-2 flex flex-wrap items-center gap-2">
              <Button variant="primary">Birincil CTA</Button>
              <Button variant="secondary">İkincil</Button>
              <Button variant="ghost">Hayalet</Button>
              <Button variant="danger">
                <Trash2 className="h-4 w-4" aria-hidden="true" />
                <span>Tehlike (Sil)</span>
              </Button>
            </div>
          </div>

          <div>
            <h3 className="text-xs font-semibold uppercase tracking-wider text-relata-text-secondary">
              Kısıt ve Durum Rozetleri
            </h3>
            <div className="mt-2 flex flex-wrap items-center gap-2">
              <Badge variant="pk" />
              <Badge variant="fk" />
              <Badge variant="unique" />
              <Badge variant="notNull" />
              <Badge variant="eyebrow">Üst Etiket</Badge>
            </div>
          </div>

          <div className="space-y-2">
            <h3 className="text-xs font-semibold uppercase tracking-wider text-relata-text-secondary">
              4 Semantik Bilgi Kutusu (Callout)
            </h3>
            <Callout variant="info">Bilgi mesajı — etkileşim ve açıklayıcı notlar (#2563eb).</Callout>
            <Callout variant="tip">Performans ipucu — indeks ve şema önerileri (#16a34a).</Callout>
            <Callout variant="warning">Uyarı — eksik PK veya tip uyumsuzluğu (#d97706).</Callout>
            <Callout variant="danger">Kritik hata — SQL üretimini bloklayan durumlar (#dc2626).</Callout>
          </div>
        </div>
      </Modal>
    </div>
  );
}
