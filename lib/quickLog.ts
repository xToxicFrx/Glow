// Pure types + logic for the Quick Log sheet (the zero-effort check-in):
// build a fully prefilled draft of today from what's already logged, merge an
// AI voice/text parse into it, and turn the confirmed draft into a save
// payload. No IO here — the server loads context, the sheet renders the
// draft, and NOTHING is written until the user taps save (the AI parse is a
// draft-filler, never a writer).

export type QuickLogSet = {
  exercise: string;
  reps: number | null;
  weightKg: number | null;
};

export type QuickLogNumbers = {
  calories: number | null;
  proteinG: number | null;
  carbsG: number | null;
  fatG: number | null;
};

/** Everything the sheet needs, loaded server-side in one pass. */
export type QuickLogContext = {
  date: string;
  /** null = no routine configured for that time of day. */
  skin: {
    am: { steps: string[]; done: boolean } | null;
    pm: { steps: string[]; done: boolean } | null;
  };
  habits: { id: string; name: string; checked: boolean }[];
  /** Today's sessions and their stretch state. */
  stretch: { sessionId: string; label: string; done: boolean }[];
  lastSession: {
    date: string;
    activity: string | null;
    durationMinutes: number | null;
    sets: QuickLogSet[];
  } | null;
  todaySessionCount: number;
  lastNutrition: { date: string; numbers: QuickLogNumbers } | null;
  todayNutrition: QuickLogNumbers | null;
  lastWeight: { date: string; weightKg: number } | null;
  todayWeightKg: number | null;
};

/**
 * The sheet's editable state. `include` gates whether a numeric section is
 * written on save — prefilled values are drafts, not facts, until confirmed.
 */
export type QuickLogDraft = {
  skinAm: boolean | null;
  skinPm: boolean | null;
  habitIds: string[];
  stretch: { sessionId: string; done: boolean }[];
  training: {
    include: boolean;
    activity: string;
    durationMinutes: number | null;
    sets: QuickLogSet[];
  };
  nutrition: { include: boolean } & QuickLogNumbers;
  weight: { include: boolean; weightKg: number | null };
};

/** What the AI parse endpoint returns after sanitizing. */
export type ParsedQuickLog = {
  habitIdsDone: string[];
  skinAmDone: boolean | null;
  skinPmDone: boolean | null;
  stretchDone: boolean | null;
  training: {
    activity: string;
    durationMinutes: number | null;
    sets: QuickLogSet[];
  } | null;
  nutrition: QuickLogNumbers | null;
  weightKg: number | null;
  summary: string;
};

/** The confirmed draft, as handed to the save action. */
export type QuickLogSave = {
  date: string;
  skinAm: boolean | null;
  skinPm: boolean | null;
  /** The complete checked set (upsert replaces); null = no habits configured. */
  habitIds: string[] | null;
  stretch: { sessionId: string; done: boolean }[];
  training: {
    activity: string;
    durationMinutes: number | null;
    sets: QuickLogSet[];
  } | null;
  nutrition: QuickLogNumbers | null;
  weightKg: number | null;
};

// Bounds mirror the module server actions (nutrition/body/fitness) so a
// value that survives sanitizing can't be rejected at save time.
export const QUICK_LOG_BOUNDS = {
  calories: 20000,
  proteinG: 2000,
  carbsG: 3000,
  fatG: 2000,
  weightKgMin: 20,
  weightKgMax: 400,
  durationMax: 1440,
  repsMax: 1000,
  setWeightMax: 1000,
  maxSets: 30,
} as const;

function clampInt(value: unknown, min: number, max: number): number | null {
  if (typeof value !== "number" || !Number.isFinite(value)) return null;
  if (value < min || value > max) return null;
  return Math.round(value);
}

function clampWeight(value: unknown): number | null {
  if (typeof value !== "number" || !Number.isFinite(value)) return null;
  if (value < QUICK_LOG_BOUNDS.weightKgMin || value > QUICK_LOG_BOUNDS.weightKgMax) {
    return null;
  }
  return Math.round(value * 10) / 10;
}

function cleanSets(sets: unknown): QuickLogSet[] {
  if (!Array.isArray(sets)) return [];
  const out: QuickLogSet[] = [];
  for (const raw of sets.slice(0, QUICK_LOG_BOUNDS.maxSets)) {
    if (typeof raw !== "object" || raw === null) continue;
    const r = raw as Record<string, unknown>;
    const exercise = typeof r.exercise === "string" ? r.exercise.trim().slice(0, 60) : "";
    if (!exercise) continue;
    out.push({
      exercise,
      reps: clampInt(r.reps, 0, QUICK_LOG_BOUNDS.repsMax),
      weightKg:
        typeof r.weightKg === "number" && Number.isFinite(r.weightKg) &&
        r.weightKg >= 0 && r.weightKg <= QUICK_LOG_BOUNDS.setWeightMax
          ? Math.round(r.weightKg * 100) / 100
          : null,
    });
  }
  return out;
}

/**
 * Everything is prefilled ("voll vorausgefüllt"): habits reflect what's
 * actually checked today, numeric sections carry the last logged values as
 * a starting point. A section starts included only when today already has a
 * row (re-saving is an idempotent upsert) — a value copied from yesterday
 * must be confirmed by a tap before it becomes today's data.
 */
export function buildQuickLogDraft(ctx: QuickLogContext): QuickLogDraft {
  const nutritionSource = ctx.todayNutrition ?? ctx.lastNutrition?.numbers ?? null;
  return {
    skinAm: ctx.skin.am ? ctx.skin.am.done : null,
    skinPm: ctx.skin.pm ? ctx.skin.pm.done : null,
    habitIds: ctx.habits.filter((h) => h.checked).map((h) => h.id),
    stretch: ctx.stretch.map((s) => ({ sessionId: s.sessionId, done: s.done })),
    training: {
      include: false,
      activity: ctx.lastSession?.activity ?? "",
      durationMinutes: ctx.lastSession?.durationMinutes ?? null,
      sets: ctx.lastSession?.sets ?? [],
    },
    nutrition: {
      include: ctx.todayNutrition !== null,
      calories: nutritionSource?.calories ?? null,
      proteinG: nutritionSource?.proteinG ?? null,
      carbsG: nutritionSource?.carbsG ?? null,
      fatG: nutritionSource?.fatG ?? null,
    },
    weight: {
      include: ctx.todayWeightKg !== null,
      weightKg: ctx.todayWeightKg ?? ctx.lastWeight?.weightKg ?? null,
    },
  };
}

/**
 * Backstop between the model and the sheet: whatever the parse claims, only
 * known habit ids survive, every number is clamped to the same bounds the
 * save actions enforce, and free text is trimmed. Called server-side before
 * the parse ever reaches the client.
 */
export function sanitizeParsed(
  raw: unknown,
  ctx: Pick<QuickLogContext, "habits" | "skin" | "stretch">,
): ParsedQuickLog {
  const r = (typeof raw === "object" && raw !== null ? raw : {}) as Record<string, unknown>;
  const knownIds = new Set(ctx.habits.map((h) => h.id));

  const habitIdsDone = Array.isArray(r.habitIdsDone)
    ? r.habitIdsDone.filter((id): id is string => typeof id === "string" && knownIds.has(id))
    : [];

  const bool = (v: unknown): boolean | null => (typeof v === "boolean" ? v : null);

  let training: ParsedQuickLog["training"] = null;
  if (typeof r.training === "object" && r.training !== null) {
    const t = r.training as Record<string, unknown>;
    const activity = typeof t.activity === "string" ? t.activity.trim().slice(0, 80) : "";
    if (activity) {
      training = {
        activity,
        durationMinutes: clampInt(t.durationMinutes, 1, QUICK_LOG_BOUNDS.durationMax),
        sets: cleanSets(t.sets),
      };
    }
  }

  let nutrition: QuickLogNumbers | null = null;
  if (typeof r.nutrition === "object" && r.nutrition !== null) {
    const n = r.nutrition as Record<string, unknown>;
    const numbers: QuickLogNumbers = {
      calories: clampInt(n.calories, 0, QUICK_LOG_BOUNDS.calories),
      proteinG: clampInt(n.proteinG, 0, QUICK_LOG_BOUNDS.proteinG),
      carbsG: clampInt(n.carbsG, 0, QUICK_LOG_BOUNDS.carbsG),
      fatG: clampInt(n.fatG, 0, QUICK_LOG_BOUNDS.fatG),
    };
    if (Object.values(numbers).some((v) => v !== null)) nutrition = numbers;
  }

  return {
    habitIdsDone,
    skinAmDone: ctx.skin.am ? bool(r.skinAmDone) : null,
    skinPmDone: ctx.skin.pm ? bool(r.skinPmDone) : null,
    stretchDone: ctx.stretch.length > 0 ? bool(r.stretchDone) : null,
    training,
    nutrition,
    weightKg: clampWeight(r.weightKg),
    summary: typeof r.summary === "string" ? r.summary.trim().slice(0, 300) : "",
  };
}

/**
 * Merge a sanitized parse into the current draft. Only what the user
 * actually said changes; mentioned numeric sections flip to included so one
 * save-tap commits them. Never un-checks anything the user checked by hand.
 */
export function mergeParsed(draft: QuickLogDraft, parsed: ParsedQuickLog): QuickLogDraft {
  const habitIds = Array.from(new Set([...draft.habitIds, ...parsed.habitIdsDone]));

  const next: QuickLogDraft = {
    ...draft,
    habitIds,
    skinAm: parsed.skinAmDone !== null && draft.skinAm !== null ? parsed.skinAmDone || draft.skinAm : draft.skinAm,
    skinPm: parsed.skinPmDone !== null && draft.skinPm !== null ? parsed.skinPmDone || draft.skinPm : draft.skinPm,
    stretch:
      parsed.stretchDone === true
        ? draft.stretch.map((s) => ({ ...s, done: true }))
        : draft.stretch,
  };

  if (parsed.training) {
    next.training = {
      include: true,
      activity: parsed.training.activity,
      durationMinutes: parsed.training.durationMinutes ?? draft.training.durationMinutes,
      sets: parsed.training.sets.length > 0 ? parsed.training.sets : draft.training.sets,
    };
  }

  if (parsed.nutrition) {
    next.nutrition = {
      include: true,
      calories: parsed.nutrition.calories ?? draft.nutrition.calories,
      proteinG: parsed.nutrition.proteinG ?? draft.nutrition.proteinG,
      carbsG: parsed.nutrition.carbsG ?? draft.nutrition.carbsG,
      fatG: parsed.nutrition.fatG ?? draft.nutrition.fatG,
    };
  }

  if (parsed.weightKg !== null) {
    next.weight = { include: true, weightKg: parsed.weightKg };
  }

  return next;
}

/** The confirmed draft → save payload. Excluded sections become null (untouched). */
export function draftToSave(
  draft: QuickLogDraft,
  ctx: QuickLogContext,
): QuickLogSave {
  const trainingReady =
    draft.training.include && draft.training.activity.trim().length > 0;
  const nutritionHasValue =
    draft.nutrition.calories !== null ||
    draft.nutrition.proteinG !== null ||
    draft.nutrition.carbsG !== null ||
    draft.nutrition.fatG !== null;

  return {
    date: ctx.date,
    skinAm: draft.skinAm,
    skinPm: draft.skinPm,
    habitIds: ctx.habits.length > 0 ? draft.habitIds : null,
    stretch: draft.stretch,
    training: trainingReady
      ? {
          activity: draft.training.activity.trim(),
          durationMinutes: draft.training.durationMinutes,
          sets: cleanSets(draft.training.sets),
        }
      : null,
    nutrition:
      draft.nutrition.include && nutritionHasValue
        ? {
            calories: draft.nutrition.calories,
            proteinG: draft.nutrition.proteinG,
            carbsG: draft.nutrition.carbsG,
            fatG: draft.nutrition.fatG,
          }
        : null,
    weightKg:
      draft.weight.include && draft.weight.weightKg !== null
        ? clampWeight(draft.weight.weightKg)
        : null,
  };
}
