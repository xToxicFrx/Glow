import { localWeekday } from "@/lib/dates";
import type { DaySatisfaction, ModuleId } from "@/lib/types/domain";

/**
 * Completion rate (0..1) by weekday for one module, 0=Sunday..6=Saturday.
 * Days missing from the window count as unsatisfied — pure pattern-finding
 * over data the user already logged, no new tracking required.
 */
export function weekdayCompletionRates(
  satisfactionByDate: ReadonlyMap<string, DaySatisfaction>,
  module: ModuleId,
): number[] {
  const totals = Array<number>(7).fill(0);
  const satisfied = Array<number>(7).fill(0);
  for (const [dateIso, day] of satisfactionByDate) {
    const weekday = localWeekday(dateIso);
    totals[weekday] = (totals[weekday] ?? 0) + 1;
    if (day[module]) satisfied[weekday] = (satisfied[weekday] ?? 0) + 1;
  }
  return totals.map((t, i) => (t > 0 ? (satisfied[i] ?? 0) / t : 0));
}

/**
 * The single weakest weekday for a module, only surfaced once there's
 * enough history to mean something (avoids a false "pattern" from 3 days
 * of data). Neutral framing — a fact, not a scolding.
 */
export function weekestDayFlag(
  rates: number[],
  sampleSize: number,
): { weekday: number; rate: number } | null {
  if (sampleSize < 14) return null;
  let worst = { weekday: 0, rate: 1 };
  rates.forEach((rate, weekday) => {
    if (rate < worst.rate) worst = { weekday, rate };
  });
  // Only worth mentioning if it's a real dip, not noise around ~equal rates.
  const avg = rates.reduce((a, b) => a + b, 0) / rates.length;
  if (avg - worst.rate < 0.15) return null;
  return worst;
}

export type DatedValue = { date: string; value: number | null };

/** Sparse date→value points reindexed onto a shared, gap-filled date axis. */
export function alignToAxis(points: DatedValue[], axis: string[]): (number | null)[] {
  const byDate = new Map(points.map((p) => [p.date, p.value]));
  return axis.map((d) => byDate.get(d) ?? null);
}

export function average(values: (number | null)[]): number | null {
  const present = values.filter((v): v is number => v !== null);
  if (present.length === 0) return null;
  return present.reduce((a, b) => a + b, 0) / present.length;
}

/** Simple first-to-last delta over whatever's actually logged in the window. */
export function trendDelta(values: (number | null)[]): number | null {
  const present = values.filter((v): v is number => v !== null);
  if (present.length < 2) return null;
  return (present.at(-1) ?? 0) - (present[0] ?? 0);
}
