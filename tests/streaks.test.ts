import { describe, expect, it } from "vitest";
import {
  computeStreaks,
  currentStreak,
  daySatisfaction,
  isFitnessSatisfied,
  isNutritionSatisfied,
  isOverallSatisfied,
  isSkinSatisfied,
  isStyleSatisfied,
} from "@/lib/streaks";
import type { DaySatisfaction } from "@/lib/types/domain";

const ALL_DONE: DaySatisfaction = {
  style: true,
  skin: true,
  fitness: true,
  nutrition: true,
};

describe("satisfaction rules (PROPOSAL §3)", () => {
  it("skin: every required step must be checked", () => {
    expect(
      isSkinSatisfied({ requiredStepIds: ["a", "b"], completedStepIds: ["b", "a"] }),
    ).toBe(true);
    expect(
      isSkinSatisfied({ requiredStepIds: ["a", "b"], completedStepIds: ["a"] }),
    ).toBe(false);
  });

  it("skin/nutrition: an empty template can never be satisfied", () => {
    expect(isSkinSatisfied({ requiredStepIds: [], completedStepIds: [] })).toBe(false);
    expect(
      isNutritionSatisfied({ requiredHabitIds: [], completedHabitIds: [] }),
    ).toBe(false);
  });

  it("nutrition: extra completed ids outside the snapshot don't hurt", () => {
    expect(
      isNutritionSatisfied({
        requiredHabitIds: ["a"],
        completedHabitIds: ["a", "added-later"],
      }),
    ).toBe(true);
  });

  it("fitness: a rest day satisfies (no streak-shaming, spec §11)", () => {
    expect(isFitnessSatisfied({ sessions: [] })).toBe(true);
  });

  it("fitness: every session that day needs its stretch", () => {
    expect(
      isFitnessSatisfied({
        sessions: [{ mobilityDone: true }, { mobilityDone: true }],
      }),
    ).toBe(true);
    expect(
      isFitnessSatisfied({
        sessions: [{ mobilityDone: true }, { mobilityDone: false }],
      }),
    ).toBe(false);
  });

  it("style: only gates the day when the fit is required", () => {
    expect(isStyleSatisfied({ fitRequired: true, fitLogged: false })).toBe(false);
    expect(isStyleSatisfied({ fitRequired: true, fitLogged: true })).toBe(true);
    expect(isStyleSatisfied({ fitRequired: false, fitLogged: false })).toBe(true);
  });

  it("overall requires all four modules", () => {
    expect(isOverallSatisfied(ALL_DONE)).toBe(true);
    expect(isOverallSatisfied({ ...ALL_DONE, nutrition: false })).toBe(false);
  });

  it("daySatisfaction composes the four rules", () => {
    expect(
      daySatisfaction({
        skin: { requiredStepIds: ["s"], completedStepIds: ["s"] },
        nutrition: { requiredHabitIds: ["h"], completedHabitIds: [] },
        fitness: { sessions: [] },
        style: { fitRequired: false, fitLogged: false },
      }),
    ).toEqual({ skin: true, nutrition: false, fitness: true, style: true });
  });
});

describe("currentStreak (unfinished-today grace)", () => {
  const days = ["d1", "d2", "d3", "d4", "d5"]; // d5 = today

  function map(satisfied: string[]): Map<string, boolean> {
    return new Map(days.map((d) => [d, satisfied.includes(d)]));
  }

  it("counts consecutive satisfied days ending today", () => {
    expect(currentStreak(map(["d1", "d2", "d3", "d4", "d5"]), days)).toBe(5);
  });

  it("an unfinished today shows yesterday's streak, not zero", () => {
    expect(currentStreak(map(["d2", "d3", "d4"]), days)).toBe(3);
  });

  it("a gap before today breaks the run", () => {
    expect(currentStreak(map(["d1", "d2", "d4", "d5"]), days)).toBe(2);
  });

  it("today satisfied right after a gap starts at 1", () => {
    expect(currentStreak(map(["d1", "d5"]), days)).toBe(1);
  });

  it("nothing satisfied is 0", () => {
    expect(currentStreak(map([]), days)).toBe(0);
  });

  it("dates missing from the map count as unsatisfied", () => {
    const sparse = new Map([["d5", true]]);
    expect(currentStreak(sparse, days)).toBe(1);
  });
});

describe("computeStreaks", () => {
  it("computes per-module currents, lastCompleted, and overall", () => {
    const days = ["2026-07-01", "2026-07-02", "2026-07-03", "2026-07-04"];
    const satisfaction = new Map<string, DaySatisfaction>([
      // style broke on the 2nd; nutrition satisfied only on the 3rd+4th
      ["2026-07-01", { style: true, skin: true, fitness: true, nutrition: false }],
      ["2026-07-02", { style: false, skin: true, fitness: true, nutrition: false }],
      ["2026-07-03", { style: true, skin: true, fitness: true, nutrition: true }],
      ["2026-07-04", { style: true, skin: true, fitness: true, nutrition: true }],
    ]);

    const result = computeStreaks(satisfaction, days);
    expect(result.skin.current).toBe(4);
    expect(result.style.current).toBe(2);
    expect(result.nutrition.current).toBe(2);
    expect(result.fitness.current).toBe(4);
    expect(result.overall.current).toBe(2);
    expect(result.overall.lastCompleted).toBe("2026-07-04");
    expect(result.style.lastCompleted).toBe("2026-07-04");
  });

  it("overall lastCompleted is null when the four never align", () => {
    const days = ["2026-07-01", "2026-07-02"];
    const satisfaction = new Map<string, DaySatisfaction>([
      ["2026-07-01", { style: true, skin: false, fitness: true, nutrition: true }],
      ["2026-07-02", { style: false, skin: true, fitness: true, nutrition: true }],
    ]);
    const result = computeStreaks(satisfaction, days);
    expect(result.overall.current).toBe(0);
    expect(result.overall.lastCompleted).toBeNull();
    expect(result.fitness.current).toBe(2);
  });
});
