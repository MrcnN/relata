import { useEffect, useId } from 'react';
import { X } from 'lucide-react';

const DRAWER_WIDTHS = {
  sm: 'max-w-sm',
  md: 'max-w-md',
  lg: 'max-w-xl',
  xl: 'max-w-2xl',
};

const SIDE_CLASSES = {
  right: 'right-0 border-l',
  left: 'left-0 border-r',
};

/**
 * Sağ veya soldan açılan yan çekmece (SQL önizleme vb. paneller için).
 * @param {object} props
 * @param {boolean} props.isOpen
 * @param {() => void} props.onClose
 * @param {string} props.title
 * @param {string} [props.eyebrow]
 * @param {'right'|'left'} [props.side='right']
 * @param {'sm'|'md'|'lg'|'xl'} [props.width='lg']
 * @param {'light'|'navy'} [props.headerTone='light']
 * @param {import('react').ReactNode} [props.footer]
 */
export function Drawer({
  isOpen,
  onClose,
  title,
  eyebrow,
  side = 'right',
  width = 'lg',
  headerTone = 'light',
  footer,
  children,
}) {
  const titleId = useId();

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

  const widthClass = DRAWER_WIDTHS[width] || DRAWER_WIDTHS.lg;
  const sideClass = SIDE_CLASSES[side] || SIDE_CLASSES.right;
  const isNavyHeader = headerTone === 'navy';

  return (
    <div className="fixed inset-0 z-50" role="dialog" aria-modal="true" aria-labelledby={titleId}>
      <div
        className="fixed inset-0 bg-relata-navy/55 backdrop-blur-[1px]"
        onClick={onClose}
        aria-hidden="true"
      />

      <aside
        className={[
          'fixed inset-y-0 z-10 flex w-full flex-col border-relata-border-subtle bg-relata-white shadow-2xl',
          sideClass,
          widthClass,
        ].join(' ')}
      >
        <header
          className={[
            'flex items-start justify-between gap-4 border-b px-5 py-4',
            isNavyHeader
              ? 'border-relata-dark-grid bg-relata-navy text-relata-white'
              : 'border-relata-border-subtle bg-relata-white text-relata-text-primary',
          ].join(' ')}
        >
          <div className="min-w-0">
            {eyebrow ? (
              <p
                className={[
                  'text-[11px] font-semibold uppercase tracking-wider',
                  isNavyHeader ? 'text-relata-eyebrow' : 'text-relata-text-secondary',
                ].join(' ')}
              >
                {eyebrow}
              </p>
            ) : null}
            <h2 id={titleId} className="mt-0.5 text-base font-semibold">
              {title}
            </h2>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Paneli kapat"
            className={[
              'rounded-lg p-1.5 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-relata-blue',
              isNavyHeader
                ? 'text-relata-white/75 hover:bg-relata-dark-canvas hover:text-relata-white'
                : 'text-relata-text-secondary hover:bg-relata-surface-hover hover:text-relata-text-primary',
            ].join(' ')}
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
      </aside>
    </div>
  );
}
