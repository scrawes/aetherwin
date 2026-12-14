interface SparklineProps {
  data: number[];
  color?: string;
  id: string;
  height?: number;
}

export function Sparkline({ data, color = "var(--accent)", id, height = 52 }: SparklineProps) {
  const width = 280;
  const safe = data.length >= 2 ? data : [0, 0];
  const step = width / (safe.length - 1);

  const points = safe.map((v, i) => {
    const clamped = Math.max(0, Math.min(100, v));
    const x = i * step;
    const y = height - (clamped / 100) * (height - 8) - 4;
    return [x, y] as const;
  });

  const linePath = points
    .map(([x, y], i) => `${i === 0 ? "M" : "L"}${x.toFixed(1)},${y.toFixed(1)}`)
    .join(" ");
  const areaPath = `${linePath} L${width},${height} L0,${height} Z`;

  return (
    <svg
      viewBox={`0 0 ${width} ${height}`}
      preserveAspectRatio="none"
      className="w-full overflow-visible"
      style={{ height }}
    >
      <defs>
        <linearGradient id={`grad-${id}`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor={color} stopOpacity="0.14" />
          <stop offset="100%" stopColor={color} stopOpacity="0.0" />
        </linearGradient>
      </defs>
      <path d={areaPath} fill={`url(#grad-${id})`} />
      <path
        d={linePath}
        fill="none"
        stroke={color}
        strokeWidth="1.75"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

interface HealthGaugeProps {
  score: number;
  label: string;
}

export function HealthGauge({ score, label }: HealthGaugeProps) {
  const clamped = Math.max(0, Math.min(100, score));
  const r = 46;
  const c = 2 * Math.PI * r;
  const offset = c - (clamped / 100) * c;
  const strokeColor =
    clamped >= 85 ? "var(--accent)" : clamped >= 65 ? "var(--warn)" : "var(--danger)";

  return (
    <div className="relative w-28 h-28 flex items-center justify-center shrink-0">
      <svg className="w-full h-full -rotate-90" viewBox="0 0 112 112">
        <circle
          cx="56"
          cy="56"
          r={r}
          fill="none"
          stroke="var(--border-hairline)"
          strokeWidth="6"
        />
        <circle
          cx="56"
          cy="56"
          r={r}
          fill="none"
          stroke={strokeColor}
          strokeWidth="6"
          strokeLinecap="round"
          strokeDasharray={c}
          strokeDashoffset={offset}
          style={{
            transition: "stroke-dashoffset 500ms cubic-bezier(0.22, 1, 0.36, 1)",
          }}
        />
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
        <span
          className="text-3xl font-semibold tracking-tight tabular-nums"
          style={{ color: "var(--text-primary)" }}
        >
          {clamped}
        </span>
        <span
          className="text-[9.5px] uppercase tracking-widest font-semibold mt-0.5"
          style={{ color: "var(--text-muted)" }}
        >
          {label}
        </span>
      </div>
    </div>
  );
}
