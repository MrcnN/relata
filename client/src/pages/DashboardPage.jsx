import {
  Database,
  FolderOpen,
  GitBranch,
  LogOut,
  Plus,
  Search,
  Table2,
  Trash2,
} from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { Badge, Button, Callout, Modal } from '../components/ui/index.js';
import { projectsApi } from '../services/apiClient.js';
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
 * Projelerim (Dashboard) ekranı: Microsoft SQL Server'dan proje listeleme, arama, sıfırdan oluşturma ve silme.
 * @param {object} props
 * @param {(project: object) => void} props.onOpenProject
 */
export function DashboardPage({ onOpenProject }) {
  const user = useAuthStore((state) => state.user);
  const logout = useAuthStore((state) => state.logout);

  const [projects, setProjects] = useState([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [isLoading, setIsLoading] = useState(true);
  const [errorMessage, setErrorMessage] = useState('');

  const [isCreateOpen, setIsCreateOpen] = useState(false);
  const [newName, setNewName] = useState('');
  const [newDescription, setNewDescription] = useState('');
  const [newDialect, setNewDialect] = useState('tsql');
  const [isCreating, setIsCreating] = useState(false);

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

  const handleCreateProject = async (event) => {
    event.preventDefault();
    if (!newName.trim()) return;

    setIsCreating(true);
    setErrorMessage('');
    try {
      const data = await projectsApi.create({
        name: newName.trim(),
        description: newDescription.trim(),
        dialect: newDialect,
        schemaJson: { tables: [], relations: [] },
      });

      setIsCreateOpen(false);
      setNewName('');
      setNewDescription('');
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

  const totalTables = projects.reduce((sum, p) => sum + (Number(p.tableCount) || 0), 0);
  const totalRelations = projects.reduce((sum, p) => sum + (Number(p.relationCount) || 0), 0);

  return (
    <div className="min-h-screen bg-relata-surface-canvas text-relata-text-body">
      {/* Üst Navbar (#0a1128) */}
      <header className="flex h-14 items-center justify-between border-b border-relata-dark-grid/60 bg-relata-navy px-6 text-relata-white">
        <div className="flex items-center gap-3">
          <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-relata-red text-relata-white shadow-sm">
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
          <div className="hidden items-center gap-2 rounded-full border border-relata-dark-grid bg-relata-dark-canvas px-3 py-1 sm:flex">
            <span className="h-1.5 w-1.5 rounded-full bg-callout-tip-border" aria-hidden="true" />
            <span className="text-xs font-medium text-relata-white/90">{user?.name}</span>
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

      {/* Koyu Grid Hero Özet Şeridi (#0b1a33 / #3b5478) */}
      <section className="relative overflow-hidden border-b border-relata-dark-grid bg-relata-dark-canvas text-relata-white">
        <div
          className="pointer-events-none absolute inset-0 opacity-40"
          style={{
            backgroundImage:
              'linear-gradient(to right, #3b5478 1px, transparent 1px), linear-gradient(to bottom, #3b5478 1px, transparent 1px)',
            backgroundSize: '26px 26px',
          }}
          aria-hidden="true"
        />
        <div className="relative z-10 mx-auto flex max-w-6xl flex-col justify-between gap-5 px-6 py-7 sm:flex-row sm:items-center">
          <div>
            <p className="font-mono text-[10px] font-semibold uppercase tracking-widest text-relata-eyebrow">
              Microsoft SQL Server Çalışma Alanı
            </p>
            <h1 className="mt-1 text-2xl font-bold tracking-tight text-relata-white sm:text-3xl">
              Veritabanı Projelerim
            </h1>
            <p className="mt-1 max-w-xl text-xs leading-relaxed text-relata-white/75 sm:text-sm">
              Şemalarınızı doğrudan SQL Server üzerinde saklayın; görsel ER tuvali ile tasarlayın
              ve canlı veritabanınıza senkronize edin.
            </p>

            <div className="mt-4 flex flex-wrap items-center gap-2 font-mono text-xs">
              <span className="inline-flex items-center gap-1.5 rounded-lg border border-relata-dark-grid bg-relata-navy/90 px-2.5 py-1 text-relata-white/90">
                <FolderOpen className="h-3.5 w-3.5 text-relata-eyebrow" aria-hidden="true" />
                <span>{projects.length} proje</span>
              </span>
              <span className="inline-flex items-center gap-1.5 rounded-lg border border-relata-dark-grid bg-relata-navy/90 px-2.5 py-1 text-relata-white/90">
                <Table2 className="h-3.5 w-3.5 text-relata-blue" aria-hidden="true" />
                <span>{totalTables} tablo</span>
              </span>
              <span className="inline-flex items-center gap-1.5 rounded-lg border border-relata-dark-grid bg-relata-navy/90 px-2.5 py-1 text-relata-white/90">
                <GitBranch className="h-3.5 w-3.5 text-relata-blue" aria-hidden="true" />
                <span>{totalRelations} ilişki</span>
              </span>
            </div>
          </div>

          <Button
            variant="primary"
            size="lg"
            onClick={() => setIsCreateOpen(true)}
            className="shrink-0 shadow-lg"
          >
            <Plus className="h-4 w-4" aria-hidden="true" />
            <span>Yeni Proje Oluştur</span>
          </Button>
        </div>
      </section>

      {/* İçerik */}
      <main className="mx-auto max-w-6xl space-y-6 px-6 py-7">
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
              className="w-full rounded-xl border border-relata-border-default bg-relata-white py-2.5 pl-9 pr-3 text-sm text-relata-text-primary shadow-sm transition-colors focus:border-relata-blue focus:outline-none focus:ring-2 focus:ring-relata-blue/25"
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
                className="h-48 animate-pulse rounded-2xl border border-relata-border-subtle bg-relata-white p-5"
              />
            ))}
          </div>
        ) : projects.length === 0 ? (
          <div className="rounded-2xl border border-relata-border-subtle bg-relata-white p-10 text-center shadow-sm">
            <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-xl border border-relata-border-subtle bg-relata-surface-panel text-relata-blue">
              <FolderOpen className="h-6 w-6" aria-hidden="true" />
            </div>
            <h2 className="mt-3 text-base font-bold text-relata-text-primary">
              {searchQuery.trim() ? 'Aramayla Eşleşen Proje Yok' : 'Henüz Proje Oluşturulmamış'}
            </h2>
            <p className="mt-1 text-xs text-relata-text-secondary">
              {searchQuery.trim()
                ? 'Farklı bir arama terimi deneyin veya aramayı temizleyin.'
                : 'Yeni Proje Oluştur butonuyla SQL Server üzerinde sıfırdan ilk veritabanı şemanızı oluşturun.'}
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
                onClick={() => handleOpenById(project.id)}
                className="group flex cursor-pointer flex-col justify-between overflow-hidden rounded-2xl border border-relata-border-subtle bg-relata-white shadow-sm transition-all duration-150 hover:-translate-y-0.5 hover:border-relata-blue hover:shadow-lg"
              >
                <div>
                  <div className="h-1.5 w-full bg-relata-navy transition-colors group-hover:bg-relata-blue" />
                  <div className="p-5 pb-3">
                    <div className="flex items-start justify-between gap-2">
                      <h2 className="line-clamp-1 text-base font-bold text-relata-text-primary group-hover:text-relata-blue">
                        {project.name}
                      </h2>
                      <Badge variant="info">{formatDialectLabel(project.dialect)}</Badge>
                    </div>

                    <p className="mt-1.5 line-clamp-2 min-h-[34px] text-xs leading-relaxed text-relata-text-secondary">
                      {project.description || 'Açıklama eklenmemiş.'}
                    </p>

                    <div className="mt-4 flex items-center gap-2.5 font-mono text-[11px] text-relata-text-body">
                      <span className="inline-flex items-center gap-1 rounded-md border border-relata-border-subtle bg-relata-surface-panel px-2 py-0.5">
                        <Table2 className="h-3 w-3 text-relata-navy" aria-hidden="true" />
                        <span>{project.tableCount} tablo</span>
                      </span>
                      <span className="inline-flex items-center gap-1 rounded-md border border-relata-border-subtle bg-relata-surface-panel px-2 py-0.5">
                        <GitBranch className="h-3 w-3 text-relata-blue" aria-hidden="true" />
                        <span>{project.relationCount} ilişki</span>
                      </span>
                    </div>
                  </div>
                </div>

                <div
                  onClick={(e) => e.stopPropagation()}
                  className="flex items-center justify-between gap-2 border-t border-relata-border-subtle bg-relata-surface-panel/50 px-5 py-3"
                >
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
      </main>

      {/* Yeni Proje Modalı */}
      <Modal
        isOpen={isCreateOpen}
        onClose={() => setIsCreateOpen(false)}
        title="Yeni Veritabanı Projesi"
        description="Sıfırdan boş bir proje doğrudan Microsoft SQL Server veritabanında oluşturulur."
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
