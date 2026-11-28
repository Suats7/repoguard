import type { CategoryScore } from '../types.ts';

interface CategoryRadarProps {
  categories: CategoryScore[];
}

const SHORT_LABELS: Record<CategoryScore['id'], string> = {
  security: 'Güvenlik',
  cicd: 'CI/CD',
  quality: 'Kod Kalitesi',
  docs: 'Doküman',
};

export function CategoryRadar({ categories }: CategoryRadarProps) {
  const ordered = ['security', 'cicd', 'quality', 'docs'].map((id) =>
    categories.find((c) => c.id === id)
  );

  const cx = 120;
  const cy = 110;
  const maxR = 68;
  // Top, Right, Bottom, Left axes
  const angles = [-Math.PI / 2, 0, Math.PI / 2, Math.PI];

  const getPoint = (ratio: number, idx: number): [number, number] => {
    const r = Math.max(0.08, ratio) * maxR;
    const angle = angles[idx];
    return [cx + r * Math.cos(angle), cy + r * Math.sin(angle)];
  };

  const dataPoints = ordered.map((cat, idx) => {
    const ratio = cat && cat.maxScore > 0 ? cat.score / cat.maxScore : 0;
    return getPoint(ratio, idx);
  });

  const polygonPoints = dataPoints.map(([x, y]) => `${x.toFixed(1)},${y.toFixed(1)}`).join(' ');

  return (
    <div className="flex flex-col items-center">
      <svg
        width="240"
        height="220"
        viewBox="0 0 240 220"
        role="img"
        aria-label="4 kategoride depo sağlık dağılım grafiği"
        className="max-w-full"
      >
        {/* Concentric diamond grids */}
        {[0.25, 0.5, 0.75, 1].map((scale) => {
          const ring = angles
            .map((a) => {
              const x = cx + maxR * scale * Math.cos(a);
              const y = cy + maxR * scale * Math.sin(a);
              return `${x.toFixed(1)},${y.toFixed(1)}`;
            })
            .join(' ');
          return (
            <polygon
              key={scale}
              points={ring}
              fill="none"
              stroke="var(--border-default)"
              strokeWidth="1"
              strokeDasharray={scale < 1 ? '3 3' : undefined}
            />
          );
        })}

        {/* Axis cross lines */}
        <line
          x1={cx}
          y1={cy - maxR}
          x2={cx}
          y2={cy + maxR}
          stroke="var(--border-muted)"
          strokeWidth="1"
        />
        <line
          x1={cx - maxR}
          y1={cy}
          x2={cx + maxR}
          y2={cy}
          stroke="var(--border-muted)"
          strokeWidth="1"
        />

        {/* Score polygon */}
        <polygon
          points={polygonPoints}
          fill="color-mix(in oklab, var(--accent) 26%, transparent)"
          stroke="var(--accent)"
          strokeWidth="2.5"
          strokeLinejoin="round"
        />

        {/* Data dots */}
        {dataPoints.map(([x, y], idx) => (
          <circle
            key={idx}
            cx={x}
            cy={y}
            r="4"
            fill="var(--accent)"
            stroke="var(--bg-surface)"
            strokeWidth="1.5"
          />
        ))}

        {/* Axis labels */}
        {ordered.map((cat, idx) => {
          if (!cat) return null;
          const label = SHORT_LABELS[cat.id];
          const textCoords: Array<{ x: number; y: number; anchor: 'middle' | 'start' | 'end' }> = [
            { x: cx, y: 18, anchor: 'middle' },
            { x: cx + maxR + 10, y: cy + 4, anchor: 'start' },
            { x: cx, y: cy + maxR + 24, anchor: 'middle' },
            { x: cx - maxR - 10, y: cy + 4, anchor: 'end' },
          ];
          const pos = textCoords[idx];
          return (
            <text
              key={cat.id}
              x={pos.x}
              y={pos.y}
              textAnchor={pos.anchor}
              fill="var(--text-secondary)"
              fontSize="11"
              fontWeight="600"
            >
              {label}
            </text>
          );
        })}
      </svg>
    </div>
  );
}
