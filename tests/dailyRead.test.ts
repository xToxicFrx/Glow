import { describe, expect, it } from "vitest";
import { signatureOf, isNutritionPrescription } from "@/lib/dailyRead";

describe("signatureOf", () => {
  it("is stable for equal input", () => {
    const a = { modules: [{ id: "skin", last7: 6 }], weight: null };
    const b = { modules: [{ id: "skin", last7: 6 }], weight: null };
    expect(signatureOf(a)).toBe(signatureOf(b));
  });

  it("changes when the snapshot changes", () => {
    const base = { modules: [{ id: "skin", last7: 6 }] };
    const changed = { modules: [{ id: "skin", last7: 5 }] };
    expect(signatureOf(base)).not.toBe(signatureOf(changed));
  });

  it("returns a hex string", () => {
    expect(signatureOf({ x: 1 })).toMatch(/^[0-9a-f]+$/);
  });
});

describe("isNutritionPrescription", () => {
  it("flags calorie and macro targets", () => {
    expect(isNutritionPrescription("Aim for 2000 calories")).toBe(true);
    expect(isNutritionPrescription("Try to hit 150g protein")).toBe(true);
    expect(isNutritionPrescription("Keep it under 1800 kcal")).toBe(true);
    expect(isNutritionPrescription("Cut carbs to 100 g")).toBe(true);
  });

  it("flags a goal bodyweight", () => {
    expect(isNutritionPrescription("Work toward losing 3 kg")).toBe(true);
    expect(isNutritionPrescription("Aim to reach 70kg")).toBe(true);
    expect(isNutritionPrescription("Target 10 lbs down")).toBe(true);
  });

  it("allows purely behavioral nudges (no numbers)", () => {
    expect(isNutritionPrescription("Add a protein source at breakfast")).toBe(false);
    expect(isNutritionPrescription("Try eating a bit more consistently")).toBe(false);
    expect(isNutritionPrescription("A glass of water before meals")).toBe(false);
  });

  it("does not flag a plain observation of the user's own logging", () => {
    // This is applied only to forward-looking suggestions, but even so a
    // day-count mention shouldn't trip the calorie/macro/weight patterns.
    expect(isNutritionPrescription("You logged food on 5 days")).toBe(false);
  });
});
