import {
  Database,
  FolderOpen,
  GitBranch,
  Layers,
  LogOut,
  Plus,
  Search,
  Table2,
  Trash2,
} from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { Badge, Button, Callout, Modal } from '../components/ui/index.js';
import { projectsApi, templatesApi } from '../services/apiClient.js';
import { useAuthStore } from '../store/useAuthStore.js';

const INPUT_CLASS =
  'w-full rounded-lg border border-relata-border-default bg-relata-white px-3 py-2 text-sm text-relata-text-primary transition-colors focus:border-relata-blue focus:outline-none focus:ring-2 focus:ring-relata-blue/25';

function formatDialectLabel(dialect) {
  if (dialect === 'mysql') return 'MySQL';
  if (dialect === 'tsql') return 'T-SQL';
  return 'PostgreSQL';
}

function formatDate(iso) {
  if (!iso) return '';
  try {
    return new Intl.DateTimeFormat('tr-TR', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    }).format(new Date(iso));
  } catch {
    return '';
  }
}

/**
 * Projelerim (Dashboard) ekranı: Microsoft SQL Server'dan proje ve hazır şablonları yükler.
 * @param {object} props
 * @param {(project: object) => void} props.onOpenProject
 */
export function DashboardPage({ onOpenProject }) {
  const user = useAuthStore((state) => state.user);
  const logout = useAuthStore((state) => state.logout);

  const [projects, setProjects] = useState([]);
  const [templates, setTemplates] = useState([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [isLoading, setIsLoading] = useState(true);
  const [errorMessage, setErrorMessage] = useState('');

  const [isCreateOpen, setIsCreateOpen] = useState(false);
  const [newName, setNewName] = useState('');
  const [newDescription, setNewDescription] = useState('');
  const [newDialect, setNewDialect] = useState('tsql');
  const [selectedTemplateSlug, setSelectedTemplateSlug] = useState('empty');
  const [isCreating, setIsCreating] = useState(false);
  const [creatingTemplateSlug, setCreatingTemplateSlug] = useState(null);

  const [pendingDelete, setPendingDelete] = useState(null);
  const [isDeleting, setIsDeleting] = useState(false);

  const fetchProjects = useCallback(async (q = '') => {
    setIsLoading(true);
    setErrorMessage('');
    try {
      const data = await projectsApi.list(q);
      setProjects(data.projects || []);
    } catch (error) {
      setErrorMessage(error.message || 'Projeler veritabanından yüklenemedi.');
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    templatesApi
      .list()
      .then((data) => setTemplates(data.templates || []))
      .catch((error) => {
        console.warn('Şablonlar yüklenemedi:', error.message);
      });
  }, []);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      fetchProjects(searchQuery.trim());
    }, 180);
    return () => window.clearTimeout(timer);
  }, [searchQuery, fetchProjects]);

  const handleOpenById = async (projectId) => {
    setErrorMessage('');
    try {
      const data = await projectsApi.get(projectId);
      onOpenProject(data.project);
    } catch (error) {
      setErrorMessage(error.message || 'Proje açılamadı.');
    }
  };

  const handleQuickStartFromTemplate = async (template) => {
    setCreatingTemplateSlug(template.slug);
    setErrorMessage('');
    try {
      const data = await projectsApi.create({
        name: template.name,
        description: template.description,
        dialect: template.dialect || 'tsql',
        schemaJson: template.schemaJson || { tables: [], relations: [] },
      });
      onOpenProject(data.project);
    } catch (error) {
      setErrorMessage(error.message || 'Şablondan proje oluşturulamadı.');
    } finally {
      setCreatingTemplateSlug(null);
    }
  };

  const handleCreateProject = async (event) => {
    event.preventDefault();
    if (!newName.trim()) return;

    setIsCreating(true);
    setErrorMessage('');
    try {
      const chosenTemplate = templates.find((t) => t.slug === selectedTemplateSlug);
      const schemaJson = chosenTemplate?.schemaJson || { tables: [], relations: [] };

      const data = await projectsApi.create({
        name: newName.trim(),
        description: newDescription.trim(),
        dialect: newDialect,
        schemaJson,
      });

      setIsCreateOpen(false);
      setNewName('');
      setNewDescription('');
      setSelectedTemplateSlug('empty');
      onOpenProject(data.project);
    } catch (error) {
      setErrorMessage(error.message || 'Proje oluşturulamadı.');
    } finally {
      setIsCreating(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!pendingDelete) return;
    setIsDeleting(true);
    setErrorMessage('');
    try {
      await projectsApi.remove(pendingDelete.id);
      setProjects((prev) => prev.filter((p) => p.id !== pendingDelete.id));
      setPendingDelete(null);
    } catch (error) {
      setErrorMessage(error.message || 'Proje silinemedi.');
    } finally {
      setIsDeleting(false);
    }
  };

  return (
    <div className="min-h-screen bg-relata-surface-canvas text-relata-text-body">
      {/* Üst Navbar (#0a1128) */}
      <header className="flex h-14 items-center justify-between border-b border-relata-dark-grid/60 bg-relata-navy px-6 text-relata-white">
        <div className="flex items-center gap-3">
          <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-relata-red text-relata-white">
            <Database className="h-4 w-4" aria-hidden="true" />
          </div>
          <div className="flex items-center gap-2">
            <span className="text-sm font-bold tracking-tight">Relata</span>
            <span className="text-[10px] font-semibold uppercase tracking-wider text-relata-eyebrow">
              Projelerim
            </span>
          </div>
        </div>

        <div className="flex items-center gap-3">
          <div className="hidden items-center gap-2 sm:flex">
            {user?.isDemo ? <Badge variant="eyebrow">Demo Hesabı</Badge> : null}
            <span className="text-xs font-medium text-relata-white/85">{user?.name}</span>
          </div>

          <button
            type="button"
            onClick={logout}
            className="inline-flex h-8 items-center gap-1.5 rounded-md border border-relata-dark-grid bg-relata-dark-canvas px-3 text-xs font-medium text-relata-white/90 transition-colors hover:border-relata-blue hover:text-relata-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-relata-blue"
          >
            <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Çıkış</span>
          </button>
        </div>
      </header>

      {/* İçerik */}
      <main className="mx-auto max-w-6xl space-y-8 px-6 py-8">
        <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
          <div>
            <h1 className="text-2xl font-bold tracking-tight text-relata-text-primary">
              Veritabanı Projelerim
            </h1>
            <p className="mt-1 text-sm text-relata-text-secondary">
              Tüm projeleriniz ve şablonlar Microsoft SQL Server üzerinde saklanır; düzenlemek için bir
              proje seçin.
            </p>
          </div>

          <Button variant="primary" size="lg" onClick={() => setIsCreateOpen(true)}>
            <Plus className="h-4 w-4" aria-hidden="true" />
            <span>Yeni Proje Oluştur</span>
          </Button>
        </div>

        {/* Arama Çubuğu */}
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="relative max-w-md flex-1">
            <Search
              className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-relata-text-secondary"
              aria-hidden="true"
            />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Proje adı veya açıklamaya göre ara..."
              aria-label="Proje ara"
              className="w-full rounded-lg border border-relata-border-default bg-relata-white py-2 pl-9 pr-3 text-sm text-relata-text-primary transition-colors focus:border-relata-blue focus:outline-none focus:ring-2 focus:ring-relata-blue/25"
            />
          </div>

          <span className="font-mono text-xs text-relata-text-secondary">
            {projects.length} proje listeleniyor
          </span>
        </div>

        {errorMessage ? (
          <Callout variant="danger" title="Veritabanı Hatası">
            {errorMessage}
          </Callout>
        ) : null}

        {/* Proje Kartları */}
        {isLoading ? (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {[1, 2, 3].map((idx) => (
              <div
                key={idx}
                className="h-44 animate-pulse rounded-xl border border-relata-border-subtle bg-relata-white p-5"
              />
            ))}
          </div>
        ) : projects.length === 0 ? (
          <div className="rounded-2xl border border-relata-border-subtle bg-relata-white p-10 text-center">
            <FolderOpen className="mx-auto h-10 w-10 text-relata-text-secondary" aria-hidden="true" />
            <h2 className="mt-3 text-base font-bold text-relata-text-primary">
              {searchQuery.trim() ? 'Aramayla Eşleşen Proje Yok' : 'Henüz Proje Oluşturulmamış'}
            </h2>
            <p className="mt-1 text-xs text-relata-text-secondary">
              {searchQuery.trim()
                ? 'Farklı bir arama terimi deneyin veya aramayı temizleyin.'
                : 'Yeni Proje Oluştur butonuyla ya da aşağıdaki hazır şablonlardan birini seçerek başlayın.'}
            </p>
            {!searchQuery.trim() ? (
              <div className="mt-4">
                <Button variant="primary" size="md" onClick={() => setIsCreateOpen(true)}>
                  <Plus className="h-4 w-4" aria-hidden="true" />
                  <span>İlk Projeyi Oluştur</span>
                </Button>
              </div>
            ) : null}
          </div>
        ) : (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {projects.map((project) => (
              <article
                key={project.id}
                className="flex flex-col justify-between rounded-xl border border-relata-border-subtle bg-relata-white p-5 shadow-sm transition-all hover:border-relata-blue hover:shadow-md"
              >
                <div>
                  <div className="flex items-start justify-between gap-2">
                    <h2 className="line-clamp-1 text-base font-bold text-relata-text-primary">
                      {project.name}
                    </h2>
                    <Badge variant="info">{formatDialectLabel(project.dialect)}</Badge>
                  </div>

                  <p className="mt-1.5 line-clamp-2 min-h-[34px] text-xs leading-relaxed text-relata-text-secondary">
                    {project.description || 'Açıklama eklenmemiş.'}
                  </p>

                  <div className="mt-4 flex items-center gap-4 font-mono text-xs text-relata-text-body">
                    <span className="inline-flex items-center gap-1">
                      <Table2 className="h-3.5 w-3.5 text-relata-navy" aria-hidden="true" />
                      {project.tableCount} tablo
                    </span>
                    <span className="inline-flex items-center gap-1">
                      <GitBranch className="h-3.5 w-3.5 text-relata-blue" aria-hidden="true" />
                      {project.relationCount} ilişki
                    </span>
                  </div>
                </div>

                <div className="mt-4 flex items-center justify-between gap-2 border-t border-relata-border-subtle pt-3">
                  <span className="text-[11px] text-relata-text-secondary">
                    {formatDate(project.updatedAt)}
                  </span>

                  <div className="flex items-center gap-1.5">
                    <Button
                      variant="danger"
                      size="sm"
                      title="Projeyi Sil"
                      aria-label={`${project.name} projesini sil`}
                      onClick={() => setPendingDelete(project)}
                    >
                      <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                    </Button>
                    <Button variant="primary" size="sm" onClick={() => handleOpenById(project.id)}>
                      <span>Editörde Aç</span>
                    </Button>
                  </div>
                </div>
              </article>
            ))}
          </div>
        )}

        {/* Hazır Şablonlar (SQL Server dbo.schema_templates tablosundan gelir) */}
        {templates.length > 0 ? (
          <section className="border-t border-relata-border-subtle pt-6">
            <div className="flex items-center gap-2">
              <Layers className="h-4 w-4 text-relata-blue" aria-hidden="true" />
              <h2 className="text-base font-bold text-relata-text-primary">
                Hazır Şema Şablonlarından Başlat
              </h2>
            </div>
            <p className="mt-1 text-xs text-relata-text-secondary">
              SQL Server şablon kütüphanesinden tek tıkla yeni proje oluşturun.
            </p>

            <div className="mt-4 grid gap-4 sm:grid-cols-3">
              {templates.map((tpl) => (
                <article
                  key={tpl.id}
                  className="flex flex-col justify-between rounded-xl border border-relata-border-subtle bg-relata-white p-4 shadow-sm"
                >
                  <div>
                    <div className="flex items-center justify-between gap-2">
                      <Badge variant="eyebrow">{tpl.category}</Badge>
                      <span className="font-mono text-[11px] text-relata-text-secondary">
                        {tpl.tableCount} tablo · {tpl.relationCount} ilişki
                      </span>
                    </div>
                    <h3 className="mt-2.5 text-sm font-bold text-relata-text-primary">{tpl.name}</h3>
                    <p className="mt-1 text-xs leading-relaxed text-relata-text-secondary">
                      {tpl.description}
                    </p>
                  </div>

                  <div className="mt-4">
                    <Button
                      variant="secondary"
                      size="sm"
                      fullWidth
                      disabled={creatingTemplateSlug === tpl.slug}
                      onClick={() => handleQuickStartFromTemplate(tpl)}
                    >
                      <Plus className="h-3.5 w-3.5 text-relata-blue" aria-hidden="true" />
                      <span>
                        {creatingTemplateSlug === tpl.slug
                          ? 'Oluşturuluyor...'
                          : 'Bu Şablonla Başlat'}
                      </span>
                    </Button>
                  </div>
                </article>
              ))}
            </div>
          </section>
        ) : null}
      </main>

      {/* Yeni Proje Modalı */}
      <Modal
        isOpen={isCreateOpen}
        onClose={() => setIsCreateOpen(false)}
        title="Yeni Veritabanı Projesi"
        description="Proje kaydı doğrudan Microsoft SQL Server veritabanında oluşturulur."
        size="md"
        footer={
          <>
            <Button variant="secondary" onClick={() => setIsCreateOpen(false)}>
              İptal
            </Button>
            <Button
              type="submit"
              form="create-project-form"
              variant="primary"
              disabled={isCreating || !newName.trim()}
            >
              {isCreating ? 'Oluşturuluyor...' : 'Oluştur ve Aç'}
            </Button>
          </>
        }
      >
        <form id="create-project-form" onSubmit={handleCreateProject} className="space-y-4">
          <div>
            <label htmlFor="new-proj-name" className="block text-xs font-semibold text-relata-text-body">
              Proje Adı
            </label>
            <input
              id="new-proj-name"
              type="text"
              required
              value={newName}
              onChange={(e) => setNewName(e.target.value)}
              placeholder="ör. Stok Takip Veritabanı"
              className={`${INPUT_CLASS} mt-1.5`}
            />
          </div>

          <div>
            <label htmlFor="new-proj-desc" className="block text-xs font-semibold text-relata-text-body">
              Açıklama (Opsiyonel)
            </label>
            <textarea
              id="new-proj-desc"
              rows={2}
              value={newDescription}
              onChange={(e) => setNewDescription(e.target.value)}
              placeholder="Projenin amacını kısaca yazın..."
              className={`${INPUT_CLASS} mt-1.5`}
            />
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label htmlFor="new-proj-dialect" className="block text-xs font-semibold text-relata-text-body">
                Hedef SQL Diyalekti
              </label>
              <select
                id="new-proj-dialect"
                value={newDialect}
                onChange={(e) => setNewDialect(e.target.value)}
                className={`${INPUT_CLASS} mt-1.5 font-mono`}
              >
                <option value="tsql">T-SQL (SQL Server)</option>
                <option value="postgres">PostgreSQL</option>
                <option value="mysql">MySQL</option>
              </select>
            </div>

            <div>
              <label htmlFor="new-proj-template" className="block text-xs font-semibold text-relata-text-body">
                Başlangıç Şablonu
              </label>
              <select
                id="new-proj-template"
                value={selectedTemplateSlug}
                onChange={(e) => setSelectedTemplateSlug(e.target.value)}
                className={`${INPUT_CLASS} mt-1.5`}
              >
                <option value="empty">Boş Tuval</option>
                {templates.map((tpl) => (
                  <option key={tpl.id} value={tpl.slug}>
                    {tpl.name} ({tpl.tableCount} tablo)
                  </option>
                ))}
              </select>
            </div>
          </div>
        </form>
      </Modal>

      {/* Proje Silme Onay Modalı */}
      <Modal
        isOpen={Boolean(pendingDelete)}
        onClose={() => setPendingDelete(null)}
        title="Projeyi Sil"
        description="Bu işlem projeyi veritabanından kalıcı olarak siler."
        size="sm"
        footer={
          <>
            <Button variant="secondary" onClick={() => setPendingDelete(null)}>
              İptal
            </Button>
            <Button variant="primary" disabled={isDeleting} onClick={handleConfirmDelete}>
              {isDeleting ? 'Siliniyor...' : 'Evet, Projeyi Sil'}
            </Button>
          </>
        }
      >
        <Callout variant="danger" title="Kalıcı Silme">
          <span className="font-semibold">{pendingDelete?.name}</span> projesi ve tüm şema verisi SQL
          Server veritabanından silinecek.
        </Callout>
      </Modal>
    </div>
  );
}
