import { Check, Copy, ExternalLink, Globe, Lock } from 'lucide-react';
import { useState } from 'react';
import { shareApi } from '../../services/apiClient.js';
import { useSchemaStore } from '../../store/useSchemaStore.js';
import { Button, Callout, Modal } from '../ui/index.js';

/**
 * Salt-okunur paylaşım bağlantısını (/share/:slug) yöneten modal.
 */
export function ShareProjectModal({ isOpen, onClose, onPreviewShare }) {
  const [isUpdating, setIsUpdating] = useState(false);
  const [copied, setCopied] = useState(false);
  const [errorMessage, setErrorMessage] = useState('');

  const activeProjectId = useSchemaStore((state) => state.activeProjectId);
  const projectName = useSchemaStore((state) => state.projectName);
  const shareSlug = useSchemaStore((state) => state.shareSlug);
  const isPublic = useSchemaStore((state) => state.isPublic);
  const setShareState = useSchemaStore((state) => state.setShareState);

  const shareUrl = shareSlug ? `${window.location.origin}/share/${shareSlug}` : '';

  const handleToggleShare = async () => {
    if (!activeProjectId) return;
    setIsUpdating(true);
    setErrorMessage('');
    try {
      const data = await shareApi.toggleShare(activeProjectId, !isPublic);
      setShareState({
        shareSlug: data.project.shareSlug,
        isPublic: data.project.isPublic,
      });
    } catch (error) {
      setErrorMessage(error.message || 'Paylaşım ayarı güncellenemedi.');
    } finally {
      setIsUpdating(false);
    }
  };

  const handleCopyUrl = async () => {
    if (!shareUrl) return;
    setErrorMessage('');
    try {
      await navigator.clipboard.writeText(shareUrl);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch (error) {
      console.warn('Paylaşım bağlantısı kopyalanamadı:', error);
      setErrorMessage('Bağlantı panoya kopyalanamadı.');
    }
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title="Projeyi Paylaş"
      description={`"${projectName}" projesi için salt-okunur paylaşım bağlantısı`}
      size="md"
      footer={
        <Button variant="secondary" onClick={onClose}>
          Kapat
        </Button>
      }
    >
      <div className="space-y-4">
        <div className="flex items-center justify-between gap-4 rounded-xl border border-relata-border-subtle bg-relata-surface-panel p-4">
          <div className="flex items-start gap-3">
            {isPublic ? (
              <Globe className="mt-0.5 h-5 w-5 shrink-0 text-relata-blue" aria-hidden="true" />
            ) : (
              <Lock className="mt-0.5 h-5 w-5 shrink-0 text-relata-text-secondary" aria-hidden="true" />
            )}
            <div>
              <p className="text-sm font-semibold text-relata-text-primary">
                {isPublic ? 'Herkese Açık Paylaşım Aktif' : 'Paylaşım Kapalı'}
              </p>
              <p className="mt-0.5 text-xs text-relata-text-secondary">
                {isPublic
                  ? 'Linke sahip herkes şemayı salt-okunur görüntüleyip SQL çıktısı alabilir.'
                  : 'Şema yalnızca sizin hesabınıza özeldir.'}
              </p>
            </div>
          </div>

          <Button
            variant={isPublic ? 'danger' : 'primary'}
            size="sm"
            disabled={isUpdating}
            onClick={handleToggleShare}
          >
            {isUpdating ? 'Güncelleniyor...' : isPublic ? 'Paylaşımı Kapat' : 'Paylaşımı Aç'}
          </Button>
        </div>

        {errorMessage ? (
          <Callout variant="danger" title="Hata">
            {errorMessage}
          </Callout>
        ) : null}

        {isPublic && shareSlug ? (
          <div className="space-y-3">
            <label htmlFor="share-url-input" className="block text-xs font-semibold text-relata-text-primary">
              Salt-Okunur Paylaşım Bağlantısı
            </label>
            <div className="flex items-center gap-2">
              <input
                id="share-url-input"
                type="text"
                readOnly
                value={shareUrl}
                onFocus={(e) => e.target.select()}
                className="flex-1 rounded-lg border border-relata-border-default bg-relata-surface-panel px-3 py-2 font-mono text-xs text-relata-text-primary focus:border-relata-blue focus:outline-none focus:ring-2 focus:ring-relata-blue/25"
              />
              <Button variant="secondary" size="md" onClick={handleCopyUrl}>
                {copied ? (
                  <>
                    <Check className="h-4 w-4 text-callout-tip-border" aria-hidden="true" />
                    <span>Kopyalandı</span>
                  </>
                ) : (
                  <>
                    <Copy className="h-4 w-4" aria-hidden="true" />
                    <span>Kopyala</span>
                  </>
                )}
              </Button>
            </div>

            <div className="flex items-center justify-between gap-2">
              <Callout variant="info" title="Salt-Okunur Koruma">
                Ziyaretçiler tablolarınızı düzenleyemez veya silemez; yalnızca diyagramı inceler ve
                SQL üretir.
              </Callout>
            </div>

            <div className="flex justify-end">
              <Button
                variant="secondary"
                size="sm"
                onClick={() => {
                  onClose();
                  if (onPreviewShare) onPreviewShare(shareSlug);
                }}
              >
                <ExternalLink className="h-3.5 w-3.5 text-relata-blue" aria-hidden="true" />
                <span>Paylaşım Sayfasını Aç</span>
              </Button>
            </div>
          </div>
        ) : (
          <Callout variant="warning" title="Bağlantı Aktif Değil">
            Salt-okunur paylaşım bağlantısı üretmek için yukarıdan &quot;Paylaşımı Aç&quot; butonuna
            tıklayın.
          </Callout>
        )}
      </div>
    </Modal>
  );
}
