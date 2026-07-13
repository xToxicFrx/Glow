import { describe, expect, it } from "vitest";
import {
  dayTotals,
  goalFraction,
  normalizeOffProduct,
  normalizeOffSearch,
  parseNutritionGoals,
  quantityLabel,
  rescaleNutrients,
  scaleNutrients,
  sumNutrients,
  type DiaryEntry,
  type Nutrients,
} from "@/lib/nutritionDiary";

const chicken100: Nutrients = { calories: 165, proteinG: 31, carbsG: 0, fatG: 3.6 };

function entry(overrides: Partial<DiaryEntry>): DiaryEntry {
  return {
    id: "e1",
    meal: "lunch",
    foodName: "Chicken",
    brand: null,
    quantity: 100,
    unit: "g",
    servingGrams: null,
    nutrients: chicken100,
    source: "manual",
    ...overrides,
  };
}

describe("scaleNutrients", () => {
  it("scales per-100g values by grams", () => {
    expect(scaleNutrients(chicken100, 150, "g", null)).toEqual({
      calories: 248,
      proteinG: 46.5,
      carbsG: 0,
      fatG: 5.4,
    });
  });

  it("resolves servings through servingGrams and defaults to 100 g without one", () => {
    expect(scaleNutrients(chicken100, 2, "serving", 30).calories).toBe(99);
    expect(scaleNutrients(chicken100, 1, "serving", null).calories).toBe(165);
  });

  it("keeps unknown fields null instead of zeroing them", () => {
    const scaled = scaleNutrients({ ...chicken100, proteinG: null }, 200, "g", null);
    expect(scaled.proteinG).toBeNull();
    expect(scaled.calories).toBe(330);
  });
});

describe("rescaleNutrients", () => {
  it("rescales stored entry values to a new quantity", () => {
    expect(rescaleNutrients(chicken100, 100, 250)).toEqual({
      calories: 413,
      proteinG: 77.5,
      carbsG: 0,
      fatG: 9,
    });
  });
});

describe("sumNutrients / dayTotals", () => {
  it("sums across entries, null-aware", () => {
    const totals = sumNutrients([
      chicken100,
      { calories: 100, proteinG: null, carbsG: 20, fatG: 1 },
    ]);
    expect(totals).toEqual({ calories: 265, proteinG: 31, carbsG: 20, fatG: 4.6 });
  });

  it("stays null when nothing is known", () => {
    expect(sumNutrients([{ calories: null, proteinG: null, carbsG: null, fatG: null }]))
      .toEqual({ calories: null, proteinG: null, carbsG: null, fatG: null });
    expect(dayTotals([]).calories).toBeNull();
  });

  it("dayTotals aggregates entry nutrients", () => {
    expect(dayTotals([entry({}), entry({ id: "e2", meal: "dinner" })]).calories).toBe(330);
  });
});

describe("goalFraction", () => {
  it("returns a clamped fraction toward the user-entered goal", () => {
    expect(goalFraction(1100, 2200)).toBe(0.5);
    expect(goalFraction(2500, 2200)).toBe(1);
  });
  it("is null without a value or goal", () => {
    expect(goalFraction(null, 2200)).toBeNull();
    expect(goalFraction(1000, null)).toBeNull();
    expect(goalFraction(1000, 0)).toBeNull();
  });
});

describe("parseNutritionGoals", () => {
  it("reads goals from settings json", () => {
    expect(
      parseNutritionGoals({ nutrition_goals: { calories: 2400, protein_g: 150 } }),
    ).toEqual({ calories: 2400, proteinG: 150, carbsG: null, fatG: null });
  });
  it("tolerates junk and rejects non-positive values", () => {
    expect(parseNutritionGoals(null).calories).toBeNull();
    expect(parseNutritionGoals({ nutrition_goals: { calories: -5, protein_g: "x" } }))
      .toEqual({ calories: null, proteinG: null, carbsG: null, fatG: null });
  });
});

describe("normalizeOffProduct", () => {
  const product = {
    code: "4000521006112",
    product_name: "Skyr Natur",
    brands: "Milbona, Lidl",
    serving_quantity: 150,
    nutriments: {
      "energy-kcal_100g": 63,
      proteins_100g: 11,
      carbohydrates_100g: 3.9,
      fat_100g: 0.2,
    },
  };

  it("maps a typical product", () => {
    const hit = normalizeOffProduct(product);
    expect(hit).toEqual({
      name: "Skyr Natur",
      brand: "Milbona",
      barcode: "4000521006112",
      per100g: { calories: 63, proteinG: 11, carbsG: 3.9, fatG: 0.2 },
      servingGrams: 150,
      source: "search",
    });
  });

  it("falls back from kJ and parses serving_size text", () => {
    const hit = normalizeOffProduct({
      product_name: "Oats",
      serving_size: "40 g",
      nutriments: { energy_100g: 1573, proteins_100g: "13.5" },
    });
    expect(hit?.per100g.calories).toBe(376);
    expect(hit?.per100g.proteinG).toBe(13.5);
    expect(hit?.servingGrams).toBe(40);
  });

  it("rejects products without a name or any calorie figure", () => {
    expect(normalizeOffProduct({ nutriments: { "energy-kcal_100g": 100 } })).toBeNull();
    expect(normalizeOffProduct({ product_name: "Mystery", nutriments: {} })).toBeNull();
    expect(normalizeOffProduct("junk")).toBeNull();
  });
});

describe("normalizeOffSearch", () => {
  it("dedupes by barcode and drops unusable products", () => {
    const hits = normalizeOffSearch({
      products: [
        { code: "1", product_name: "A", nutriments: { "energy-kcal_100g": 50 } },
        { code: "1", product_name: "A again", nutriments: { "energy-kcal_100g": 50 } },
        { product_name: "", nutriments: { "energy-kcal_100g": 10 } },
        { code: "2", product_name: "B", nutriments: { "energy-kcal_100g": 80 } },
      ],
    });
    expect(hits.map((h) => h.name)).toEqual(["A", "B"]);
  });
  it("tolerates junk input", () => {
    expect(normalizeOffSearch(null)).toEqual([]);
    expect(normalizeOffSearch({ products: "x" })).toEqual([]);
  });
});

describe("quantityLabel", () => {
  it("labels grams, servings with known grams, and bare servings", () => {
    expect(quantityLabel({ quantity: 150, unit: "g", servingGrams: null })).toBe("150 g");
    expect(quantityLabel({ quantity: 2, unit: "serving", servingGrams: 30 })).toBe("2 × 30 g");
    expect(quantityLabel({ quantity: 1, unit: "serving", servingGrams: null })).toBe("1 serving");
  });
});
