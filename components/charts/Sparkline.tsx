// Tiny inline trend line for the daily read. Follows the same dataviz rules as
// LineChart: 2px round stroke, a single neutral hue, and — critically — the
// domain is scoped to the data (NOT zero-based), because position encodes value
// and zero-basing a narrow range (weight ±1kg) would flatten the signal. One
// end dot anchors "now". No axis, no grid — a sparkline is deliberately mute.

const SPARK_BLUE = "#3987e5";

export function Sparkline({
  values,
  color = SPARK_BLUE,
  width = 72,
  height = 24,
}: {
  values: number[];
  color?: string;
  width?: number;
  height?: number;
}) {
  if (values.length < 2) return null;

  const min = Math.min(...values);
  const max = Math.max(...values);
  const pad = (max - min) * 0.15 || Math.max(Math.abs(max) * 0.1, 1);
  const lo = min - pad;
  const range = max + pad - lo || 1;

  const stroke = 2;
  const r = 2.5;
  const innerW = width - stroke - r * 2;
  const innerH = height - stroke - r;

  const pts = values.map((v, i) => {
    const x = stroke / 2 + (i / (values.length - 1)) * innerW;
    const y = height - stroke / 2 - ((v - lo) / range) * innerH;
    return [x, y] as const;
  });

  const d = pts
    .map((p, i) => `${i === 0 ? "M" : "L"}${p[0].toFixed(1)} ${p[1].toFixed(1)}`)
    .join(" ");
  const last = pts[pts.length - 1]!;

  return (
    <svg
      width={width}
      height={height}
      viewBox={`0 0 ${width} ${height}`}
      fill="none"
      aria-hidden
    >
      <path
        d={d}
        stroke={color}
        strokeWidth={stroke}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <circle cx={last[0]} cy={last[1]} r={r} fill={color} />
    </svg>
  );
}
