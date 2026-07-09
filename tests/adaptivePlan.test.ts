import { describe, expect, it } from "vitest";
import { daysOnStage, stageAdvanceNudge } from "@/lib/adaptivePlan";

describe("daysOnStage", () => {
  it("counts whole days from a timestamp's date", () => {
    expect(daysOnStage("2026-06-25T09:30:00Z", "2026-07-09")).toBe(14);
  });
  it("never goes negative and tolerates junk", () => {
    expect(daysOnStage("2026-07-20T00:00:00Z", "2026-07-09")).toBe(0);
    expect(daysOnStage("not-a-date", "2026-07-09")).toBe(0);
  });
});

describe("stageAdvanceNudge", () => {
  const base = {
    currentStage: 2,
    totalStages: 4,
    stageStartedAtIso: "2026-06-20T00:00:00Z",
    nextStageName: "Chest to bar",
    sessionsLast14: 8,
    todayIso: "2026-07-09",
  };

  it("suggests when time-on-stage and consistency thresholds are both met", () => {
    const n = stageAdvanceNudge(base);
    expect(n.suggest).toBe(true);
    expect(n.daysOnStage).toBe(19);
    expect(n.nextStageName).toBe("Chest to bar");
  });

  it("does not suggest before enough days on the stage", () => {
    expect(stageAdvanceNudge({ ...base, stageStartedAtIso: "2026-07-01T00:00:00Z" }).suggest).toBe(false);
  });

  it("does not suggest without consistent training", () => {
    expect(stageAdvanceNudge({ ...base, sessionsLast14: 3 }).suggest).toBe(false);
  });

  it("does not suggest on the final stage", () => {
    expect(stageAdvanceNudge({ ...base, currentStage: 4 }).suggest).toBe(false);
  });

  it("does not suggest without a start timestamp", () => {
    expect(stageAdvanceNudge({ ...base, stageStartedAtIso: null }).suggest).toBe(false);
  });
});
