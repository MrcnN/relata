import { BaseEdge, EdgeLabelRenderer, getSmoothStepPath } from '@xyflow/react';
import { useSchemaStore } from '../../store/useSchemaStore.js';

function resolveMarkers(cardinality, suffix) {
  // source = FK tarafı, target = referans verilen PK tarafı
  if (cardinality === '1:1') {
    return {
      markerStart: `url(#relata-one-${suffix})`,
      markerEnd: `url(#relata-one-${suffix})`,
    };
  }
  if (cardinality === 'N:M') {
    return {
      markerStart: `url(#relata-many-${suffix})`,
      markerEnd: `url(#relata-many-${suffix})`,
    };
  }
  return {
    markerStart: `url(#relata-many-${suffix})`,
    markerEnd: `url(#relata-one-${suffix})`,
  };
}

/**
 * 1:1, 1:N ve N:M kardinalite işaretleri ile ilişki etiketi gösteren özel kenar bileşeni.
 * Seçili durumda anlamsal mavi (#2563eb) ile vurgulanır.
 */
export function RelationEdge({
  id,
  sourceX,
  sourceY,
  targetX,
  targetY,
  sourcePosition,
  targetPosition,
  data,
  selected,
}) {
  const theme = useSchemaStore((state) => state.theme);
  const setSelected = useSchemaStore((state) => state.setSelected);

  const relation = data?.relation;
  const cardinality = relation?.cardinality || '1:N';
  const isDarkCanvas = theme === 'dark';

  const [edgePath, labelX, labelY] = getSmoothStepPath({
    sourceX,
    sourceY,
    sourcePosition,
    targetX,
    targetY,
    targetPosition,
    borderRadius: 10,
  });

  const strokeColor = selected ? '#2563eb' : isDarkCanvas ? '#f8fafc' : '#6b7280';
  const markerSuffix = selected ? 'active' : isDarkCanvas ? 'dark' : 'light';
  const { markerStart, markerEnd } = resolveMarkers(cardinality, markerSuffix);

  return (
    <>
      <BaseEdge
        id={id}
        path={edgePath}
        markerStart={markerStart}
        markerEnd={markerEnd}
        interactionWidth={18}
        style={{
          stroke: strokeColor,
          strokeWidth: selected ? 2.4 : 1.75,
          strokeDasharray: cardinality === 'N:M' ? '5 4' : undefined,
          opacity: selected ? 1 : isDarkCanvas ? 0.72 : 0.85,
        }}
      />

      <EdgeLabelRenderer>
        <div
          style={{
            position: 'absolute',
            transform: `translate(-50%, -50%) translate(${labelX}px, ${labelY}px)`,
            pointerEvents: 'all',
          }}
          className="nodrag nopan"
        >
          <button
            type="button"
            onClick={(event) => {
              event.stopPropagation();
              setSelected(id, 'relation');
            }}
            title={`İlişki: ${cardinality} (Düzenlemek için tıkla)`}
            className={[
              'rounded-full border px-2 py-0.5 font-mono text-[10px] font-semibold leading-tight shadow-sm transition-colors',
              'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-relata-blue',
              selected
                ? 'border-relata-blue bg-relata-blue text-relata-white'
                : isDarkCanvas
                  ? 'border-relata-dark-grid bg-relata-navy text-relata-white hover:border-relata-blue'
                  : 'border-relata-border-default bg-relata-white text-relata-text-primary hover:border-relata-blue hover:text-relata-blue',
            ].join(' ')}
          >
            {cardinality}
          </button>
        </div>
      </EdgeLabelRenderer>
    </>
  );
}
