import {
  MODULES,
  type DaySatisfaction,
  type ModuleId,
  type StreakModule,
} from "@/lib/types/domain";

// Satisfaction rules — the single definition consumed by streak recompute
// (phase 4) and the WeekStrip. See docs/PROPOSAL.md §3 for the rationale;
// notably: a rest day SATISFIES fitness (no streak-shaming, spec §11).

type SkinDay = { requiredStepIds: string[]; completedStepIds: string[] };
type NutritionDay = { requiredHabitIds: string[]; completedHabitIds: string[] };
type FitnessDay = { sessions: { mobilityDone: boolean }[] };
type StyleDay = { fitLogged: boolean; fitRequired: boolean };

function allCompleted(required: string[], completed: string[]): boolean {
  if (required.length === 0) return false;
  const done = new Set(completed);
  return required.every((id) => done.has(id));
}

export function isSkinSatisfied(day: SkinDay): boolean {
  return allCompleted(day.requiredStepIds, day.completedStepIds);
}

export function isNutritionSatisfied(day: NutritionDay): boolean {
  return allCompleted(day.requiredHabitIds, day.completedHabitIds);
}

export function isFitnessSatisfied(day: FitnessDay): boolean {
  return day.sessions.every((s) => s.mobilityDone);
}

export function isStyleSatisfied(day: StyleDay): boolean {
  return day.fitRequired ? day.fitLogged : true;
}

export function isOverallSatisfied(day: DaySatisfaction): boolean {
  return day.style && day.skin && day.fitness && day.nutrition;
}

export type DayInputs = {
  skin: SkinDay;
  nutrition: NutritionDay;
  fitness: FitnessDay;
  style: StyleDay;
};

export function daySatisfaction(day: DayInputs): DaySatisfaction {
  return {
    skin: isSkinSatisfied(day.skin),
    nutrition: isNutritionSatisfied(day.nutrition),
    fitness: isFitnessSatisfied(day.fitness),
    style: isStyleSatisfied(day.style),
  };
}

/**
 * Consecutive satisfied days counted backwards from `today`, where an
 * unfinished today never breaks the streak (docs/PROPOSAL.md §3).
 * `satisfiedByDate` is keyed by local ISO date; missing days are unsatisfied.
 */
export function currentStreak(
  satisfiedByDate: ReadonlyMap<string, boolean>,
  daysOldestFirst: readonly string[],
): number {
  let count = 0;
  for (let i = daysOldestFirst.length - 1; i >= 0; i--) {
    const date = daysOldestFirst[i];
    if (date === undefined) break;
    const satisfied = satisfiedByDate.get(date) ?? false;
    const isToday = i === daysOldestFirst.length - 1;
    if (satisfied) {
      count++;
    } else if (!isToday) {
      break;
    }
  }
  return count;
}

export type StreakComputation = Record<
  StreakModule,
  { current: number; lastCompleted: string | null }
>;

/**
 * All five streaks from a satisfaction window. Idempotent and pure — the
 * server recompute and any future rebuild both go through here.
 */
export function computeStreaks(
  satisfactionByDate: ReadonlyMap<string, DaySatisfaction>,
  daysOldestFirst: readonly string[],
): StreakComputation {
  const modules: StreakModule[] = [...MODULES, "overall"];
  const result = {} as StreakComputation;

  for (const m of modules) {
    const satisfied = new Map<string, boolean>();
    let lastCompleted: string | null = null;
    for (const date of daysOldestFirst) {
      const day = satisfactionByDate.get(date);
      const sat =
        day !== undefined &&
        (m === "overall" ? isOverallSatisfied(day) : day[m]);
      satisfied.set(date, sat);
      if (sat) lastCompleted = date;
    }
    result[m] = {
      current: currentStreak(satisfied, daysOldestFirst),
      lastCompleted,
    };
  }

  return result;
}

export type { FitnessDay, ModuleId, NutritionDay, SkinDay, StyleDay };
