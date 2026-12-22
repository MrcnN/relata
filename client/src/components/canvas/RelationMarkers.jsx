/**
 * React Flow kenar çizgileri için 1 (tek çizgi) ve N (kaz ayağı / crow's foot) SVG marker tanımları.
 * Normal ve seçili (#2563eb) durumları için açık/koyu tema renkleriyle üretilir.
 */
export function RelationMarkers() {
  const variants = [
    { suffix: 'light', color: '#6b7280' },
    { suffix: 'dark', color: '#f8fafc' },
    { suffix: 'active', color: '#2563eb' },
  ];

  return (
    <svg className="pointer-events-none absolute h-0 w-0" aria-hidden="true">
      <defs>
        {variants.map(({ suffix, color }) => (
          <g key={suffix}>
            <marker
              id={`relata-one-${suffix}`}
              viewBox="0 0 14 14"
              refX="10"
              refY="7"
              markerWidth="12"
              markerHeight="12"
              orient="auto-start-reverse"
            >
              <line x1="6" y1="2" x2="6" y2="12" stroke={color} strokeWidth="2" strokeLinecap="round" />
              <line x1="0" y1="7" x2="14" y2="7" stroke={color} strokeWidth="1.75" />
            </marker>

            <marker
              id={`relata-many-${suffix}`}
              viewBox="0 0 14 14"
              refX="13"
              refY="7"
              markerWidth="13"
              markerHeight="13"
              orient="auto-start-reverse"
            >
              <path
                d="M 1 7 L 13 2 M 1 7 L 13 7 M 1 7 L 13 12"
                fill="none"
                stroke={color}
                strokeWidth="1.75"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </marker>
          </g>
        ))}
      </defs>
    </svg>
  );
}
