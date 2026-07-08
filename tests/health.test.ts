import { describe, expect, it } from "vitest";
import { bmiCategory, computeBmi, cmToIn, inToCm, kgToLb, lbToKg } from "@/lib/health";

describe("computeBmi", () => {
  it("computes the standard formula", () => {
    expect(computeBmi(70, 175)).toBeCloseTo(22.86, 1);
  });

  it("returns null for non-positive inputs", () => {
    expect(computeBmi(0, 175)).toBeNull();
    expect(computeBmi(70, 0)).toBeNull();
    expect(computeBmi(-5, 175)).toBeNull();
  });
});

describe("bmiCategory", () => {
  it("labels neutrally across the range without value judgment", () => {
    expect(bmiCategory(17)).toBe("Below typical range");
    expect(bmiCategory(22)).toBe("Typical range");
    expect(bmiCategory(27)).toBe("Above typical range");
    expect(bmiCategory(33)).toBe("Well above typical range");
  });
});

describe("unit conversions round-trip", () => {
  it("kg <-> lb", () => {
    expect(lbToKg(kgToLb(70))).toBeCloseTo(70, 6);
  });
  it("cm <-> in", () => {
    expect(inToCm(cmToIn(180))).toBeCloseTo(180, 6);
  });
});
