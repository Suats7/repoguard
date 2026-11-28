import type { AuditGrade } from '../types.ts';

interface ScoreGaugeProps {
  score: number;
  grade: AuditGrade;
  size?: number;
}

const GRADE_STYLE: Record<
  AuditGrade,
  { stroke: string; badgeBg: string; label: string }
> = {
  'A+': {
    stroke: 'var(--success)',
    badgeBg: 'var(--success-soft)',
    label: 'Üretim Hazır',
  },
  A: {
    stroke: 'var(--success)',
    badgeBg: 'var(--success-soft)',
    label: 'Güçlü Mimari',
  },
  B: {
    stroke: 'var(--accent)',
    badgeBg: 'var(--accent-soft)',
    label: 'İyi — İyileştirilebilir',
  },
  C: {
    stroke: 'var(--warn)',
    badgeBg: 'var(--warn-soft)',
    label: 'Eksikler Var',
  },
  D: {
    stroke: 'var(--danger)',
    badgeBg: 'var(--danger-soft)',
    label: 'Yüksek Risk',
  },
};

export function ScoreGauge({ score, grade, size = 148 }: ScoreGaugeProps) {
  const clamped = Math.max(0, Math.min(100, score));
  const strokeWidth = 11;
  const center = size / 2;
  const radius = center - strokeWidth;
  const circumference = 2 * Math.PI * radius;
  const dashOffset = circumference - (clamped / 100) * circumference;
  const style = GRADE_STYLE[grade];

  return (
    <div className="flex flex-col items-center gap-2">
      <div
        className="relative inline-flex items-center justify-center"
        style={{ width: size, height: size }}
        role="img"
        aria-label={`Genel sağlık skoru 100 üzerinden ${clamped}, not ${grade}`}
      >
        <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`}>
          <circle
            cx={center}
            cy={center}
            r={radius}
            fill="none"
            stroke="var(--border-default)"
            strokeWidth={strokeWidth}
          />
          <circle
            cx={center}
            cy={center}
            r={radius}
            fill="none"
            stroke={style.stroke}
            strokeWidth={strokeWidth}
            strokeLinecap="round"
            strokeDasharray={circumference}
            strokeDashoffset={dashOffset}
            transform={`rotate(-90 ${center} ${center})`}
            className="motion-safe-transition transition-[stroke-dashoffset] duration-700 ease-out"
          />
        </svg>

        <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
          <span className="text-3xl font-extrabold tracking-tight text-[var(--text-primary)]">
            {clamped}
          </span>
          <span className="text-xs font-medium text-[var(--text-muted)]">/ 100</span>
        </div>
      </div>

      <div className="flex items-center gap-2">
        <span
          className="rounded-full px-3 py-0.5 text-xs font-bold"
          style={{
            backgroundColor: style.badgeBg,
            color: style.stroke,
          }}
        >
          Not: {grade}
        </span>
        <span className="text-xs font-medium text-[var(--text-secondary)]">
          {style.label}
        </span>
      </div>
    </div>
  );
}
