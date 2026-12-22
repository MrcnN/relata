import { useEffect, useId } from 'react';
import { X } from 'lucide-react';

const MODAL_SIZES = {
  sm: 'max-w-md',
  md: 'max-w-lg',
  lg: 'max-w-2xl',
  xl: 'max-w-4xl',
};

/**
 * Erişilebilir diyalog penceresi (ESC ve arkaplan tıklamasıyla kapanabilir).
 * @param {object} props
 * @param {boolean} props.isOpen
 * @param {() => void} props.onClose
 * @param {string} props.title
 * @param {string} [props.description]
 * @param {'sm'|'md'|'lg'|'xl'} [props.size='md']
 * @param {boolean} [props.closeOnBackdrop=true]
 * @param {import('react').ReactNode} [props.footer]
 */
export function Modal({
  isOpen,
  onClose,
  title,
  description,
  size = 'md',
  closeOnBackdrop = true,
  footer,
  children,
}) {
  const titleId = useId();
  const descriptionId = useId();

  useEffect(() => {
    if (!isOpen) return undefined;

    const handleKeyDown = (event) => {
      if (event.key === 'Escape') {
        onClose();
      }
    };

    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    window.addEventListener('keydown', handleKeyDown);

    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const sizeClass = MODAL_SIZES[size] || MODAL_SIZES.md;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby={titleId}
      aria-describedby={description ? descriptionId : undefined}
    >
      <div
        className="fixed inset-0 bg-relata-navy/60 backdrop-blur-[1px]"
        onClick={closeOnBackdrop ? onClose : undefined}
        aria-hidden="true"
      />

      <div
        className={[
          'relative z-10 flex max-h-[85vh] w-full flex-col overflow-hidden rounded-xl border border-relata-border-subtle bg-relata-white shadow-2xl',
          sizeClass,
        ].join(' ')}
      >
        <header className="flex items-start justify-between gap-4 border-b border-relata-border-subtle px-5 py-4">
          <div className="min-w-0">
            <h2 id={titleId} className="text-base font-semibold text-relata-text-primary">
              {title}
            </h2>
            {description ? (
              <p id={descriptionId} className="mt-0.5 text-xs text-relata-text-secondary">
                {description}
              </p>
            ) : null}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Pencereyi kapat"
            className="rounded-lg p-1.5 text-relata-text-secondary transition-colors hover:bg-relata-surface-hover hover:text-relata-text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-relata-blue"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </header>

        <div className="flex-1 overflow-y-auto px-5 py-4 text-sm text-relata-text-body">{children}</div>

        {footer ? (
          <footer className="flex items-center justify-end gap-2 border-t border-relata-border-subtle bg-relata-surface-panel px-5 py-3">
            {footer}
          </footer>
        ) : null}
      </div>
    </div>
  );
}
