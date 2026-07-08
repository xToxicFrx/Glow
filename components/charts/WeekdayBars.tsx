"use client";

import { useState } from "react";

const WEEKDAY_LABELS = ["S", "M", "T", "W", "T", "F", "S"];

/**
 * Single-hue column chart: completion % by day-of-week for one module.
 * Mark spec: ≤24px thick, 4px rounded cap, square baseline, per-bar tap
 * tooltip (dataviz skill). One series → no legend, per skill's own-series rule.
 */
export function WeekdayBars({
  color,
  values,
}: {
  color: string;
  /** 0..1 completion rate, Sunday-first, length 7. */
  values: number[];
}) {
  const [active, setActive] = useState<number | null>(null);
  const width = 280;
  const height = 92;
  const barW = 20;
  const gap = (width - barW * 7) / 8;
  const baseline = height - 16;
  const maxBarH = baseline - 8;

  return (
    <div className="relative">
      <svg viewBox={`0 0 ${width} ${height}`} className="w-full" role="img" aria-label="Completion by day of week">
        <line x1={0} x2={width} y1={baseline} y2={baseline} stroke="var(--separator)" strokeWidth={1} />
        {values.map((v, i) => {
          const h = Math.max(v, 0) * maxBarH;
          const barX = gap + i * (barW + gap);
          const barY = baseline - h;
          const isActive = active === i;
          return (
            <g key={i}>
              <rect
                x={barX}
                y={height - 12}
                width={barW}
                height={12}
                fill="transparent"
                onPointerEnter={() => setActive(i)}
                onPointerLeave={() => setActive((a) => (a === i ? null : a))}
                onClick={() => setActive((a) => (a === i ? null : i))}
              />
              <rect
                x={barX}
                y={barY}
                width={barW}
                height={Math.max(h, 2)}
                rx={4}
                fill={color}
                opacity={isActive ? 1 : 0.85}
              />
              <rect
                x={barX}
                y={barY + Math.max(h, 2) - 4}
                width={barW}
                height={4}
                fill={color}
              />
              <text
                x={barX + barW / 2}
                y={height - 2}
                textAnchor="middle"
                className="fill-label-3 text-[9px] font-semibold"
              >
                {WEEKDAY_LABELS[i]}
              </text>
            </g>
          );
        })}
      </svg>

      {active !== null ? (
        <div
          className="pointer-events-none absolute top-0 -translate-x-1/2 rounded-lg border border-white/10 bg-surface-3 px-2 py-1 text-caption font-semibold tabular-nums text-label shadow-lg"
          style={{ left: `${((gap + active * (barW + gap) + barW / 2) / width) * 100}%` }}
        >
          {Math.round(values[active]! * 100)}%
        </div>
      ) : null}
    </div>
  );
}
