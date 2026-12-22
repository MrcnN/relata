const VARIANT_CLASSES = {
  primary:
    'bg-relata-red text-relata-white border border-transparent hover:bg-relata-red-dark active:bg-relata-red-dark shadow-sm',
  secondary:
    'bg-relata-white text-relata-text-primary border border-relata-border-default hover:bg-relata-surface-hover active:bg-relata-border-subtle shadow-sm',
  ghost:
    'bg-transparent text-relata-text-body border border-transparent hover:bg-relata-surface-hover hover:text-relata-text-primary',
  danger:
    'bg-callout-danger-bg text-relata-red border border-relata-red/40 hover:bg-relata-red hover:text-relata-white hover:border-relata-red active:bg-relata-red-dark',
};

const SIZE_CLASSES = {
  sm: 'h-8 px-2.5 text-xs gap-1.5 rounded-md',
  md: 'h-9 px-3.5 text-sm gap-2 rounded-lg',
  lg: 'h-10 px-4 text-sm gap-2 rounded-lg',
};

/**
 * Tasarım sistemi tokenlarına bağlı temel buton bileşeni.
 * @param {object} props
 * @param {'primary'|'secondary'|'ghost'|'danger'} [props.variant='secondary']
 * @param {'sm'|'md'|'lg'} [props.size='md']
 * @param {boolean} [props.fullWidth=false]
 */
export function Button({
  variant = 'secondary',
  size = 'md',
  type = 'button',
  fullWidth = false,
  className = '',
  disabled = false,
  children,
  ...rest
}) {
  const variantClass = VARIANT_CLASSES[variant] || VARIANT_CLASSES.secondary;
  const sizeClass = SIZE_CLASSES[size] || SIZE_CLASSES.md;
  const widthClass = fullWidth ? 'w-full' : '';

  return (
    <button
      type={type}
      disabled={disabled}
      className={[
        'inline-flex items-center justify-center whitespace-nowrap font-medium transition-colors duration-150 select-none',
        'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-relata-blue focus-visible:ring-offset-2',
        'disabled:pointer-events-none disabled:opacity-50',
        variantClass,
        sizeClass,
        widthClass,
        className,
      ]
        .filter(Boolean)
        .join(' ')}
      {...rest}
    >
      {children}
    </button>
  );
}
