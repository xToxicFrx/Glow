import { describe, expect, it } from "vitest";
import {
  buildQuickLogDraft,
  draftToSave,
  mergeParsed,
  sanitizeParsed,
  type ParsedQuickLog,
  type QuickLogContext,
} from "@/lib/quickLog";

function ctx(overrides: Partial<QuickLogContext> = {}): QuickLogContext {
  return {
    date: "2026-07-11",
    skin: {
      am: { steps: ["Cleanser", "SPF"], done: false },
      pm: { steps: ["Cleanser"], done: true },
    },
    habits: [
      { id: "h1", name: "Protein at each meal", checked: true },
      { id: "h2", name: "Hydrated", checked: false },
    ],
    stretch: [{ sessionId: "s1", label: "Calisthenics · 45 min", done: false }],
    lastSession: {
      date: "2026-07-09",
      activity: "Calisthenics",
      durationMinutes: 45,
      sets: [{ exercise: "Pull-up", reps: 8, weightKg: null }],
    },
    todaySessionCount: 1,
    lastNutrition: {
      date: "2026-07-10",
      numbers: { calories: 2400, proteinG: 140, carbsG: 250, fatG: 80 },
    },
    todayNutrition: null,
    lastWeight: { date: "2026-07-08", weightKg: 71.4 },
    todayWeightKg: null,
    ...overrides,
  };
}

describe("buildQuickLogDraft", () => {
  it("prefills everything from the last logged values", () => {
    const draft = buildQuickLogDraft(ctx());
    expect(draft.skinAm).toBe(false);
    expect(draft.skinPm).toBe(true);
    expect(draft.habitIds).toEqual(["h1"]);
    expect(draft.training.activity).toBe("Calisthenics");
    expect(draft.training.sets).toHaveLength(1);
    expect(draft.nutrition.calories).toBe(2400);
    expect(draft.weight.weightKg).toBe(71.4);
  });

  it("keeps prefilled-from-yesterday sections excluded until confirmed", () => {
    const draft = buildQuickLogDraft(ctx());
    expect(draft.training.include).toBe(false);
    expect(draft.nutrition.include).toBe(false);
    expect(draft.weight.include).toBe(false);
  });

  it("includes sections that today already has rows for (idempotent re-save)", () => {
    const draft = buildQuickLogDraft(
      ctx({
        todayNutrition: { calories: 1800, proteinG: null, carbsG: null, fatG: null },
        todayWeightKg: 71.0,
      }),
    );
    expect(draft.nutrition.include).toBe(true);
    expect(draft.nutrition.calories).toBe(1800);
    expect(draft.weight.include).toBe(true);
    expect(draft.weight.weightKg).toBe(71.0);
  });

  it("marks missing routines as null instead of false", () => {
    const draft = buildQuickLogDraft(ctx({ skin: { am: null, pm: null } }));
    expect(draft.skinAm).toBeNull();
    expect(draft.skinPm).toBeNull();
  });
});

describe("sanitizeParsed", () => {
  const base = ctx();

  it("drops unknown habit ids and clamps out-of-range numbers", () => {
    const parsed = sanitizeParsed(
      {
        habitIdsDone: ["h2", "evil-id"],
        skinAmDone: true,
        nutrition: { calories: 99999, proteinG: 150, carbsG: null, fatG: null },
        weightKg: 5,
        summary: "x".repeat(500),
      },
      base,
    );
    expect(parsed.habitIdsDone).toEqual(["h2"]);
    expect(parsed.nutrition?.calories).toBeNull();
    expect(parsed.nutrition?.proteinG).toBe(150);
    expect(parsed.weightKg).toBeNull();
    expect(parsed.summary).toHaveLength(300);
  });

  it("ignores skin/stretch flags when nothing is configured", () => {
    const parsed = sanitizeParsed(
      { skinAmDone: true, stretchDone: true },
      { ...base, skin: { am: null, pm: null }, stretch: [] },
    );
    expect(parsed.skinAmDone).toBeNull();
    expect(parsed.stretchDone).toBeNull();
  });

  it("drops a training block without an activity and set rows without an exercise", () => {
    expect(
      sanitizeParsed({ training: { activity: "  ", sets: [] } }, base).training,
    ).toBeNull();
    const parsed = sanitizeParsed(
      {
        training: {
          activity: "Push day",
          durationMinutes: 60,
          sets: [
            { exercise: "", reps: 10, weightKg: 20 },
            { exercise: "Bench", reps: 8, weightKg: 60 },
          ],
        },
      },
      base,
    );
    expect(parsed.training?.sets).toEqual([{ exercise: "Bench", reps: 8, weightKg: 60 }]);
  });

  it("tolerates junk input entirely", () => {
    const parsed = sanitizeParsed("garbage", base);
    expect(parsed.habitIdsDone).toEqual([]);
    expect(parsed.training).toBeNull();
    expect(parsed.nutrition).toBeNull();
  });
});

describe("mergeParsed", () => {
  const empty: ParsedQuickLog = {
    habitIdsDone: [],
    skinAmDone: null,
    skinPmDone: null,
    stretchDone: null,
    training: null,
    nutrition: null,
    weightKg: null,
    summary: "",
  };

  it("adds spoken habits without unchecking manual ones", () => {
    const draft = buildQuickLogDraft(ctx());
    const merged = mergeParsed(draft, { ...empty, habitIdsDone: ["h2"] });
    expect(merged.habitIds.sort()).toEqual(["h1", "h2"]);
  });

  it("never un-checks a routine the user already checked", () => {
    const draft = buildQuickLogDraft(ctx());
    const merged = mergeParsed(draft, { ...empty, skinPmDone: false, skinAmDone: true });
    expect(merged.skinPm).toBe(true);
    expect(merged.skinAm).toBe(true);
  });

  it("activates mentioned sections and fills only spoken fields", () => {
    const draft = buildQuickLogDraft(ctx());
    const merged = mergeParsed(draft, {
      ...empty,
      nutrition: { calories: 2100, proteinG: null, carbsG: null, fatG: null },
      weightKg: 70.8,
    });
    expect(merged.nutrition.include).toBe(true);
    expect(merged.nutrition.calories).toBe(2100);
    // unspoken macros keep the prefilled draft values
    expect(merged.nutrition.proteinG).toBe(140);
    expect(merged.weight).toEqual({ include: true, weightKg: 70.8 });
  });

  it("replaces the training draft when a session was described", () => {
    const draft = buildQuickLogDraft(ctx());
    const merged = mergeParsed(draft, {
      ...empty,
      training: { activity: "Run", durationMinutes: 30, sets: [] },
      stretchDone: true,
    });
    expect(merged.training.include).toBe(true);
    expect(merged.training.activity).toBe("Run");
    // no sets spoken → keep the prefilled last-session sets as the draft
    expect(merged.training.sets).toHaveLength(1);
    expect(merged.stretch[0]?.done).toBe(true);
  });
});

describe("draftToSave", () => {
  it("nulls out excluded sections", () => {
    const context = ctx();
    const save = draftToSave(buildQuickLogDraft(context), context);
    expect(save.training).toBeNull();
    expect(save.nutrition).toBeNull();
    expect(save.weightKg).toBeNull();
    expect(save.habitIds).toEqual(["h1"]);
    expect(save.skinAm).toBe(false);
    expect(save.skinPm).toBe(true);
  });

  it("carries confirmed sections through, cleaned", () => {
    const context = ctx();
    const draft = buildQuickLogDraft(context);
    draft.training.include = true;
    draft.nutrition.include = true;
    draft.weight.include = true;
    const save = draftToSave(draft, context);
    expect(save.training?.activity).toBe("Calisthenics");
    expect(save.nutrition?.calories).toBe(2400);
    expect(save.weightKg).toBe(71.4);
  });

  it("drops a confirmed training section that lost its activity", () => {
    const context = ctx();
    const draft = buildQuickLogDraft(context);
    draft.training.include = true;
    draft.training.activity = "   ";
    expect(draftToSave(draft, context).training).toBeNull();
  });

  it("sends null habitIds when no habits are configured", () => {
    const context = ctx({ habits: [] });
    expect(draftToSave(buildQuickLogDraft(context), context).habitIds).toBeNull();
  });
});
