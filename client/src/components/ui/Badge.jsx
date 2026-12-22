const BADGE_PRESETS = {
  pk: {
    defaultLabel: 'PK',
    classes: 'bg-relata-navy text-relata-white border-relata-navy',
  },
  fk: {
    defaultLabel: 'FK',
    classes: 'bg-callout-info-bg text-callout-info-text border-callout-info-border/35',
  },
  unique: {
    defaultLabel: 'UNIQUE',
    classes: 'bg-callout-tip-bg text-callout-tip-text border-callout-tip-border/35',
  },
  notNull: {
    defaultLabel: 'NOT NULL',
    classes: 'bg-relata-surface-hover text-relata-text-body border-relata-border-default',
  },
  eyebrow: {
    defaultLabel: '',
    classes: 'bg-relata-navy text-relata-eyebrow border-relata-dark-grid',
  },
  info: {
    defaultLabel: '',
    classes: 'bg-callout-info-bg text-callout-info-text border-callout-info-border/35',
  },
  tip: {
    defaultLabel: '',
    classes: 'bg-callout-tip-bg text-callout-tip-text border-callout-tip-border/35',
  },
  warning: {
    defaultLabel: '',
    classes: 'bg-callout-warning-bg text-callout-warning-text border-callout-warning-border/35',
  },
  danger: {
    defaultLabel: '',
    classes: 'bg-callout-danger-bg text-callout-danger-text border-callout-danger-border/35',
  },
};

/**
 * Veritabanı kısıtları (PK, FK, UNIQUE, NOT NULL) ve durum etiketleri için rozet.
 * @param {object} props
 * @param {'pk'|'fk'|'unique'|'notNull'|'eyebrow'|'info'|'tip'|'warning'|'danger'} [props.variant='notNull']
 */
export function Badge({ variant = 'notNull', className = '', children }) {
  const preset = BADGE_PRESETS[variant] || BADGE_PRESETS.notNull;
  const content = children ?? preset.defaultLabel;

  return (
    <span
      className={[
        'inline-flex items-center rounded border px-1.5 py-0.5 font-mono text-[10px] font-semibold uppercase tracking-wide leading-none select-none',
        preset.classes,
        className,
      ]
        .filter(Boolean)
        .join(' ')}
    >
      {content}
    </span>
  );
}
