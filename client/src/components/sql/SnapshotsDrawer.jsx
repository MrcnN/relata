import { useReactFlow } from '@xyflow/react';
import { BookmarkPlus, Clock, RotateCcw, Trash2 } from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { snapshotsApi } from '../../services/apiClient.js';
import { useSchemaStore } from '../../store/useSchemaStore.js';
import { Badge, Button, Callout, Drawer } from '../ui/index.js';

function formatDate(iso) {
  if (!iso) return '';
  try {
    return new Intl.DateTimeFormat('tr-TR', {
      day: '2-digit',
      month: 'short',
      hour: '2-digit',
      minute: '2-digit',
    }).format(new Date(iso));
  } catch {
    return '';
  }
}

/**
 * Proje sürüm geçmişi (Snapshots) çekmecesi: anlık görüntü kaydetme, geri dönme ve silme.
 */
export function SnapshotsDrawer({ isOpen, onClose }) {
  const { fitView } = useReactFlow();
  const [snapshots, setSnapshots] = useState([]);
  const [label, setLabel] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [restoringId, setRestoringId] = useState(null);
  const [errorMessage, setErrorMessage] = useState('');
  const [successMessage, setSuccessMessage] = useState('');

  const activeProjectId = useSchemaStore((state) => state.activeProjectId);
  const tables = useSchemaStore((state) => state.tables);
  const relations = useSchemaStore((state) => state.relations);
  const dialect = useSchemaStore((state) => state.dialect);
  const isDirty = useSchemaStore((state) => state.isDirty);
  const saveProjectToDb = useSchemaStore((state) => state.saveProjectToDb);
  const loadProject = useSchemaStore((state) => state.loadProject);

  const fetchSnapshots = useCallback(async () => {
    if (!activeProjectId) return;
    setIsLoading(true);
    setErrorMessage('');
    try {
      const data = await snapshotsApi.list(activeProjectId);
      setSnapshots(data.snapshots || []);
    } catch (error) {
      setErrorMessage(error.message || 'Sürüm geçmişi yüklenemedi.');
    } finally {
      setIsLoading(false);
    }
  }, [activeProjectId]);

  useEffect(() => {
    if (isOpen) {
      setSuccessMessage('');
      fetchSnapshots();
    }
  }, [isOpen, fetchSnapshots]);

  const handleCreateSnapshot = async (event) => {
    event.preventDefault();
    if (!activeProjectId) return;

    setIsSaving(true);
    setErrorMessage('');
    setSuccessMessage('');
    try {
      if (isDirty) {
        await saveProjectToDb();
      }
      const data = await snapshotsApi.create(activeProjectId, {
        label: label.trim() || `Sürüm ${snapshots.length + 1}`,
        dialect,
        schemaJson: { tables, relations },
      });
      setSnapshots((prev) => [data.snapshot, ...prev]);
      setLabel('');
      setSuccessMessage('Yeni sürüm SQL Server veritabanına kaydedildi.');
    } catch (error) {
      setErrorMessage(error.message || 'Sürüm kaydedilemedi.');
    } finally {
      setIsSaving(false);
    }
  };

  const handleRestore = async (snapshot) => {
    if (!activeProjectId) return;
    setRestoringId(snapshot.id);
    setErrorMessage('');
    setSuccessMessage('');
    try {
      if (isDirty) {
        await saveProjectToDb();
      }
      const data = await snapshotsApi.restore(activeProjectId, snapshot.id);
      loadProject(data.project);
      setSnapshots(data.snapshots || []);
      setSuccessMessage(`"${snapshot.label}" sürümüne dönüldü (önceki durum yedeklendi).`);
      window.requestAnimationFrame(() => {
        fitView({ duration: 300, padding: 0.2 });
      });
    } catch (error) {
      setErrorMessage(error.message || 'Sürüme geri dönülemedi.');
    } finally {
      setRestoringId(null);
    }
  };

  const handleDelete = async (snapshotId) => {
    if (!activeProjectId) return;
    setErrorMessage('');
    try {
      await snapshotsApi.remove(activeProjectId, snapshotId);
      setSnapshots((prev) => prev.filter((s) => s.id !== snapshotId));
    } catch (error) {
      setErrorMessage(error.message || 'Sürüm silinemedi.');
    }
  };

  return (
    <Drawer
      isOpen={isOpen}
      onClose={onClose}
      eyebrow="Sürüm Geçmişi"
      title="Anlık Görüntüler (Snapshots)"
      headerTone="navy"
      width="md"
      footer={
        <Button variant="secondary" onClick={onClose}>
          Kapat
        </Button>
      }
    >
      <div className="space-y-4">
        <form
          onSubmit={handleCreateSnapshot}
          className="space-y-2.5 rounded-xl border border-relata-border-subtle bg-relata-surface-panel p-3.5"
        >
          <label htmlFor="snapshot-label" className="block text-xs font-semibold text-relata-text-primary">
            Mevcut Şemayı Sürüm Olarak Kaydet
          </label>
          <input
            id="snapshot-label"
            type="text"
            value={label}
            onChange={(e) => setLabel(e.target.value)}
            placeholder="ör. v1.2 Sipariş İlişkileri"
            className="w-full rounded-lg border border-relata-border-default bg-relata-white px-3 py-1.5 text-xs text-relata-text-primary focus:border-relata-blue focus:outline-none focus:ring-2 focus:ring-relata-blue/25"
          />
          <Button type="submit" variant="primary" size="sm" fullWidth disabled={isSaving}>
            <BookmarkPlus className="h-3.5 w-3.5" aria-hidden="true" />
            <span>{isSaving ? 'Kaydediliyor...' : 'Anlık Görüntü Kaydet'}</span>
          </Button>
        </form>

        {errorMessage ? (
          <Callout variant="danger" title="Hata">
            {errorMessage}
          </Callout>
        ) : null}

        {successMessage ? (
          <Callout variant="tip" title="Tamamlandı">
            {successMessage}
          </Callout>
        ) : null}

        <div className="space-y-2.5">
          <h3 className="text-xs font-semibold uppercase tracking-wider text-relata-text-secondary">
            Kayıtlı Sürümler ({snapshots.length})
          </h3>

          {isLoading ? (
            <p className="py-4 text-center text-xs text-relata-text-secondary">
              Sürüm geçmişi yükleniyor...
            </p>
          ) : snapshots.length === 0 ? (
            <Callout variant="info" title="Henüz Sürüm Yok">
              Önemli değişikliklerden önce buradan bir anlık görüntü kaydedebilirsiniz.
            </Callout>
          ) : (
            snapshots.map((snap) => (
              <div
                key={snap.id}
                className="rounded-xl border border-relata-border-subtle bg-relata-white p-3.5 shadow-sm"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="truncate text-sm font-semibold text-relata-text-primary">
                      {snap.label}
                    </p>
                    <div className="mt-1 flex items-center gap-2 text-[11px] text-relata-text-secondary">
                      <span className="inline-flex items-center gap-1">
                        <Clock className="h-3 w-3" aria-hidden="true" />
                        {formatDate(snap.createdAt)}
                      </span>
                      <span>·</span>
                      <span className="font-mono">
                        {snap.tableCount} tablo, {snap.relationCount} ilişki
                      </span>
                    </div>
                  </div>

                  <Badge variant="info">
                    {snap.dialect === 'mysql' ? 'MySQL' : snap.dialect === 'tsql' ? 'T-SQL' : 'PG'}
                  </Badge>
                </div>

                <div className="mt-3 flex items-center justify-end gap-1.5 border-t border-relata-border-subtle pt-2.5">
                  <Button
                    variant="danger"
                    size="sm"
                    title="Sürümü sil"
                    aria-label={`${snap.label} sürümünü sil`}
                    onClick={() => handleDelete(snap.id)}
                  >
                    <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                  </Button>
                  <Button
                    variant="secondary"
                    size="sm"
                    disabled={restoringId === snap.id}
                    onClick={() => handleRestore(snap)}
                  >
                    <RotateCcw className="h-3.5 w-3.5 text-relata-blue" aria-hidden="true" />
                    <span>{restoringId === snap.id ? 'Yükleniyor...' : 'Geri Dön'}</span>
                  </Button>
                </div>
              </div>
            ))
          )}
        </div>
      </div>
    </Drawer>
  );
}
