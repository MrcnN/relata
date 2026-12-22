import { AlertOctagon, AlertTriangle, Info, Lightbulb } from 'lucide-react';

const CALLOUT_CONFIG = {
  info: {
    label: 'Not',
    Icon: Info,
    container: 'bg-callout-info-bg border-callout-info-border/30 border-l-callout-info-border text-callout-info-text',
    icon: 'text-callout-info-border',
  },
  tip: {
    label: 'İpucu',
    Icon: Lightbulb,
    container: 'bg-callout-tip-bg border-callout-tip-border/30 border-l-callout-tip-border text-callout-tip-text',
    icon: 'text-callout-tip-border',
  },
  warning: {
    label: 'Uyarı',
    Icon: AlertTriangle,
    container:
      'bg-callout-warning-bg border-callout-warning-border/30 border-l-callout-warning-border text-callout-warning-text',
    icon: 'text-callout-warning-border',
  },
  danger: {
    label: 'Kritik',
    Icon: AlertOctagon,
    container:
      'bg-callout-danger-bg border-callout-danger-border/30 border-l-callout-danger-border text-callout-danger-text',
    icon: 'text-callout-danger-border',
  },
};

/**
 * Şema doğrulama ve bilgi bildirimleri için 4 semantik renk şemalı kutu.
 * @param {object} props
 * @param {'info'|'tip'|'warning'|'danger'} [props.variant='info']
 * @param {string} [props.title]
 * @param {import('react').ReactNode} [props.action]
 */
export function Callout({ variant = 'info', title, action, className = '', children }) {
  const config = CALLOUT_CONFIG[variant] || CALLOUT_CONFIG.info;
  const { Icon } = config;
  const heading = title ?? config.label;

  return (
    <div
      role={variant === 'danger' ? 'alert' : 'status'}
      className={[
        'flex items-start gap-2.5 rounded-lg border border-l-4 px-3 py-2.5 text-xs leading-relaxed',
        config.container,
        className,
      ]
        .filter(Boolean)
        .join(' ')}
    >
      <Icon className={['mt-0.5 h-4 w-4 shrink-0', config.icon].join(' ')} aria-hidden="true" />
      <div className="min-w-0 flex-1">
        {heading ? <p className="font-semibold tracking-tight">{heading}</p> : null}
        {children ? <div className="mt-0.5 opacity-95">{children}</div> : null}
        {action ? <div className="mt-2">{action}</div> : null}
      </div>
    </div>
  );
}
