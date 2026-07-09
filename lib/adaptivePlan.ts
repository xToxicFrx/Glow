// Pure signal for the "living" fitness plan: when has someone been on a skill
// stage long enough, and trained consistently enough, that it's worth *asking*
// whether they're ready to advance? It never advances anything — it returns a
// gentle yes/no the UI turns into an optional, one-tap prompt. Kept honest:
// it's "you've been here a while and training regularly", not a claim that a
// stage is "mastered" (the app can't know that), and never a prescribed number.

const ADVANCE_MIN_DAYS = 14;
const ADVANCE_MIN_SESSIONS = 6;

export type StageNudge = {
  suggest: boolean;
  daysOnStage: number;
  nextStageName: string;
};

/** Whole days between a timestamp's date and a local ISO date (never negative). */
export function daysOnStage(startIso: string, todayIso: string): number {
  const start = Date.parse(startIso.slice(0, 10));
  const today = Date.parse(todayIso.slice(0, 10));
  if (Number.isNaN(start) || Number.isNaN(today)) return 0;
  return Math.max(0, Math.floor((today - start) / 86_400_000));
}

export function stageAdvanceNudge(input: {
  currentStage: number;
  totalStages: number;
  stageStartedAtIso: string | null;
  nextStageName: string;
  sessionsLast14: number;
  todayIso: string;
}): StageNudge {
  const {
    currentStage,
    totalStages,
    stageStartedAtIso,
    nextStageName,
    sessionsLast14,
    todayIso,
  } = input;

  // Nothing to advance to, or no start timestamp to reason from.
  if (currentStage >= totalStages || !stageStartedAtIso) {
    return { suggest: false, daysOnStage: 0, nextStageName };
  }

  const days = daysOnStage(stageStartedAtIso, todayIso);
  const suggest = days >= ADVANCE_MIN_DAYS && sessionsLast14 >= ADVANCE_MIN_SESSIONS;
  return { suggest, daysOnStage: days, nextStageName };
}
