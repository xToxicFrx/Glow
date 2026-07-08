"use client";

import { useId, useMemo, useState } from "react";

// Cross-cutting insight charts (weight/calories/exercise trends) use one
// neutral hue family — distinct from all four module colors so a trend line
// never gets misread as belonging to a specific module.
export const CHART_BLUE = "#3987e5";
export const CHART_YELLOW = "#c98500";
export const CHART_ORANGE = "#d95926";

export type LineSeries = {
  label: string;
  color: string;
  /** Aligned to a shared `points` x-axis; null = no data that point. */
  values: (number | null)[];
};

/**
 * SVG trend line(s) over a shared set of x-axis labels. Mark spec: 2px round
 * line, 8px end marker with a 2px surface ring, direct end-label, hairline
 * gridlines, shared-X tap/hover tooltip (dataviz skill §marks/§interaction).
 */
export function LineChart({
  points,
  series,
  unit,
  height = 160,
}: {
  /** X-axis category labels, e.g. short dates. */
  points: string[];
  series: LineSeries[];
  unit?: string;
  height?: number;
}) {
  const gid = useId();
  const [activeIndex, setActiveIndex] = useState<number | null>(null);

  const width = 320;
  const padTop = 20;
  const padBottom = 24;
  const padX = 8;
  const plotW = width - padX * 2;
  const plotH = height - padTop - padBottom;

  // Unlike a bar (area encodes value, must start at 0), a line's position
  // encodes value — zero-basing a narrow-range trend (body weight, a lift's
  // working weight) flattens the actual signal near one edge. Scope the
  // domain to the data with headroom instead.
  const allValues = series.flatMap((s) => s.values.filter((v): v is number => v !== null));
  const rawMax = allValues.length > 0 ? Math.max(...allValues) : 1;
  const rawMin = allValues.length > 0 ? Math.min(...allValues) : 0;
  const pad = (rawMax - rawMin) * 0.15 || Math.max(Math.abs(rawMax) * 0.1, 1);
  const max = rawMax + pad;
  const min = rawMin - pad;
  const range = max - min || 1;

  const x = (i: number) =>
    padX + (points.length <= 1 ? plotW / 2 : (i / (points.length - 1)) * plotW);
  const y = (v: number) => padTop + plotH - ((v - min) / range) * plotH;

  const gridLines = useMemo(() => {
    const steps = 3;
    return Array.from({ length: steps + 1 }, (_, i) => min + (range * i) / steps);
  }, [min, range]);

  function pathFor(values: (number | null)[]): string {
    let d = "";
    let drawing = false;
    values.forEach((v, i) => {
      if (v === null) {
        drawing = false;
        return;
      }
      const cmd = drawing ? "L" : "M";
      d += `${cmd}${x(i).toFixed(1)},${y(v).toFixed(1)} `;
      drawing = true;
    });
    return d.trim();
  }

  const hasData = allValues.length > 0;

  return (
    <div className="relative">
      {series.length > 1 ? (
        <div className="mb-2 flex flex-wrap gap-3">
          {series.map((s) => (
            <span key={s.label} className="flex items-center gap-1.5 text-caption text-label-2">
              <span
                className="h-[2px] w-4 rounded-full"
                style={{ backgroundColor: s.color }}
              />
              {s.label}
            </span>
          ))}
        </div>
      ) : null}

      {!hasData ? (
        <p className="py-8 text-center text-caption text-label-3">
          Not enough logged days yet — keep tracking to see a trend.
        </p>
      ) : (
        <svg
          viewBox={`0 0 ${width} ${height}`}
          className="w-full touch-none"
          role="img"
          aria-label={`${series.map((s) => s.label).join(", ")} trend`}
          onPointerMove={(e) => {
            const rect = e.currentTarget.getBoundingClientRect();
            const px = ((e.clientX - rect.left) / rect.width) * width;
            const nearest = Math.round(
              ((px - padX) / plotW) * (points.length - 1),
            );
            setActiveIndex(Math.min(Math.max(nearest, 0), points.length - 1));
          }}
          onPointerLeave={() => setActiveIndex(null)}
        >
          {gridLines.map((g, i) => (
            <line
              key={i}
              x1={padX}
              x2={width - padX}
              y1={y(g)}
              y2={y(g)}
              stroke="var(--separator)"
              strokeWidth={1}
            />
          ))}

          {series.map((s) => (
            <g key={s.label}>
              <path
                d={pathFor(s.values)}
                fill="none"
                stroke={s.color}
                strokeWidth={2}
                strokeLinecap="round"
                strokeLinejoin="round"
              />
              {s.values.map((v, i) => {
                if (v === null) return null;
                const isLast =
                  i === s.values.length - 1 ||
                  s.values.slice(i + 1).every((later) => later === null);
                if (!isLast) return null;
                return (
                  <g key={i}>
                    <circle cx={x(i)} cy={y(v)} r={5} fill={s.color} stroke="var(--surface)" strokeWidth={2} />
                    <text
                      x={x(i)}
                      y={y(v) - 10}
                      textAnchor="end"
                      className="fill-label text-[10px] font-semibold"
                    >
                      {v}
                      {unit ?? ""}
                    </text>
                  </g>
                );
              })}
            </g>
          ))}

          {activeIndex !== null ? (
            <line
              x1={x(activeIndex)}
              x2={x(activeIndex)}
              y1={padTop}
              y2={padTop + plotH}
              stroke="var(--label-3)"
              strokeWidth={1}
            />
          ) : null}

          {points.map((_, i) => (
            <rect
              key={i}
              x={x(i) - plotW / Math.max(points.length, 1) / 2}
              y={padTop}
              width={plotW / Math.max(points.length, 1)}
              height={plotH}
              fill="transparent"
              onPointerEnter={() => setActiveIndex(i)}
            />
          ))}
        </svg>
      )}

      {activeIndex !== null && hasData ? (
        <div
          className="pointer-events-none absolute top-0 rounded-lg border border-white/10 bg-surface-3 px-2.5 py-1.5 text-caption shadow-lg"
          style={{
            left: `${(x(activeIndex) / width) * 100}%`,
            transform:
              activeIndex > points.length / 2 ? "translateX(-100%)" : "translateX(0)",
          }}
        >
          <p className="mb-0.5 font-medium text-label-2">{points[activeIndex]}</p>
          {series.map((s) => {
            const v = s.values[activeIndex];
            return (
              <p key={s.label} className="flex items-center gap-1.5">
                <span className="h-[2px] w-2.5 rounded-full" style={{ backgroundColor: s.color }} />
                <span className="font-semibold tabular-nums text-label">
                  {v ?? "—"}
                  {unit ?? ""}
                </span>
              </p>
            );
          })}
        </div>
      ) : null}
    </div>
  );
}
