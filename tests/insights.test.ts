import { describe, expect, it } from "vitest";
import {
  alignToAxis,
  average,
  trendDelta,
  weekdayCompletionRates,
  weekestDayFlag,
} from "@/lib/insights";
import type { DaySatisfaction } from "@/lib/types/domain";

const DAY: DaySatisfaction = { style: true, skin: true, fitness: true, nutrition: true };
const NIGHT: DaySatisfaction = { style: false, skin: false, fitness: false, nutrition: false };

describe("weekdayCompletionRates", () => {
  it("computes per-weekday rate for a module, missing days count unsatisfied", () => {
    // 2026-07-05 is a Sunday.
    const map = new Map<string, DaySatisfaction>([
      ["2026-07-05", DAY], // Sun
      ["2026-07-12", NIGHT], // Sun
      ["2026-07-06", DAY], // Mon
    ]);
    const rates = weekdayCompletionRates(map, "skin");
    expect(rates[0]).toBeCloseTo(0.5, 5); // Sunday: 1/2 satisfied
    expect(rates[1]).toBe(1); // Monday: 1/1
    expect(rates[2]).toBe(0); // Tuesday: no data
  });
});

describe("weekestDayFlag", () => {
  it("returns null under the 14-day minimum sample", () => {
    expect(weekestDayFlag([0.2, 1, 1, 1, 1, 1, 1], 10)).toBeNull();
  });

  it("returns null when rates are roughly even (no real dip)", () => {
    expect(weekestDayFlag([0.9, 0.85, 0.88, 0.9, 0.92, 0.87, 0.86], 30)).toBeNull();
  });

  it("flags the weakest day once there's a real dip and enough history", () => {
    const rates = [0.2, 1, 1, 1, 1, 1, 1];
    expect(weekestDayFlag(rates, 30)).toEqual({ weekday: 0, rate: 0.2 });
  });
});

describe("alignToAxis", () => {
  it("fills gaps with null and preserves axis order", () => {
    const axis = ["2026-07-01", "2026-07-02", "2026-07-03"];
    const points = [
      { date: "2026-07-01", value: 70 },
      { date: "2026-07-03", value: 71 },
    ];
    expect(alignToAxis(points, axis)).toEqual([70, null, 71]);
  });
});

describe("average / trendDelta", () => {
  it("average ignores nulls", () => {
    expect(average([70, null, 72])).toBe(71);
    expect(average([null, null])).toBeNull();
  });

  it("trendDelta compares first to last present value", () => {
    expect(trendDelta([70, null, 68])).toBe(-2);
    expect(trendDelta([70])).toBeNull();
    expect(trendDelta([])).toBeNull();
  });
});
