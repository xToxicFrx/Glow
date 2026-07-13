// Pure types + logic for the nutrition diary (v1.3, the YAZIO-style layer):
// scaling per-100g nutrients to a logged quantity, meal/day totals,
// normalizing Open Food Facts products, and parsing the USER-ENTERED goals.
// No IO — API routes and actions call in here, and tests pin the math.
//
// Guardrail: goals are read from what the user typed, never computed. The
// progress helper returns a plain fraction for a neutral "X of your Y" ring —
// no judgment states, no over-limit color codes.

export const MEALS = ["breakfast", "lunch", "dinner", "snack"] as const;
export type MealId = (typeof MEALS)[number];

export const MEAL_LABEL: Record<MealId, string> = {
  breakfast: "Breakfast",
  lunch: "Lunch",
  dinner: "Dinner",
  snack: "Snacks",
};

export type Nutrients = {
  calories: number | null;
  proteinG: number | null;
  carbsG: number | null;
  fatG: number | null;
};

export type EntryUnit = "g" | "ml" | "serving";

/** A searchable food on a per-100g basis (OFF hit, custom food, or barcode). */
export type FoodHit = {
  name: string;
  brand: string | null;
  barcode: string | null;
  per100g: Nutrients;
  /** Grams of one serving when the product declares it. */
  servingGrams: number | null;
  source: "search" | "barcode" | "custom";
  /** Set for hits backed by a custom_foods row. */
  customFoodId?: string;
};

/** One diary row, nutrients stored for the logged quantity. */
export type DiaryEntry = {
  id: string;
  meal: MealId;
  foodName: string;
  brand: string | null;
  quantity: number;
  unit: EntryUnit;
  servingGrams: number | null;
  nutrients: Nutrients;
  source: "search" | "barcode" | "custom" | "ai" | "manual";
};

export type NutritionGoals = Nutrients;

const round1 = (n: number) => Math.round(n * 10) / 10;

/** Grams (or ml, treated 1:1) represented by a quantity in a given unit. */
export function quantityGrams(
  quantity: number,
  unit: EntryUnit,
  servingGrams: number | null,
): number {
  if (unit === "serving") return quantity * (servingGrams ?? 100);
  return quantity;
}

/** Scale per-100g nutrients to a logged quantity. Unknown fields stay null. */
export function scaleNutrients(
  per100g: Nutrients,
  quantity: number,
  unit: EntryUnit,
  servingGrams: number | null,
): Nutrients {
  const factor = quantityGrams(quantity, unit, servingGrams) / 100;
  return {
    calories: per100g.calories === null ? null : Math.round(per100g.calories * factor),
    proteinG: per100g.proteinG === null ? null : round1(per100g.proteinG * factor),
    carbsG: per100g.carbsG === null ? null : round1(per100g.carbsG * factor),
    fatG: per100g.fatG === null ? null : round1(per100g.fatG * factor),
  };
}

/** Rescale nutrients already stored for oldQuantity to a new quantity of the same unit. */
export function rescaleNutrients(
  nutrients: Nutrients,
  oldQuantity: number,
  newQuantity: number,
): Nutrients {
  const factor = newQuantity / oldQuantity;
  return {
    calories: nutrients.calories === null ? null : Math.round(nutrients.calories * factor),
    proteinG: nutrients.proteinG === null ? null : round1(nutrients.proteinG * factor),
    carbsG: nutrients.carbsG === null ? null : round1(nutrients.carbsG * factor),
    fatG: nutrients.fatG === null ? null : round1(nutrients.fatG * factor),
  };
}

/** Null-aware sum: unknown values don't zero a total, all-unknown stays null. */
export function sumNutrients(list: Nutrients[]): Nutrients {
  const sum = (pick: (n: Nutrients) => number | null): number | null => {
    const known = list.map(pick).filter((v): v is number => v !== null);
    if (known.length === 0) return null;
    return round1(known.reduce((a, b) => a + b, 0));
  };
  const calories = sum((n) => n.calories);
  return {
    calories: calories === null ? null : Math.round(calories),
    proteinG: sum((n) => n.proteinG),
    carbsG: sum((n) => n.carbsG),
    fatG: sum((n) => n.fatG),
  };
}

export function mealEntries(entries: DiaryEntry[], meal: MealId): DiaryEntry[] {
  return entries.filter((e) => e.meal === meal);
}

export function dayTotals(entries: DiaryEntry[]): Nutrients {
  return sumNutrients(entries.map((e) => e.nutrients));
}

/** Fraction toward a user-entered goal, clamped to [0,1]; null when either side is unknown. */
export function goalFraction(value: number | null, goal: number | null): number | null {
  if (value === null || goal === null || goal <= 0) return null;
  return Math.min(1, value / goal);
}

/** user_settings.settings.nutrition_goals → typed goals. Tolerates junk. */
export function parseNutritionGoals(settings: unknown): NutritionGoals {
  const empty: NutritionGoals = { calories: null, proteinG: null, carbsG: null, fatG: null };
  if (typeof settings !== "object" || settings === null) return empty;
  const raw = (settings as Record<string, unknown>).nutrition_goals;
  if (typeof raw !== "object" || raw === null) return empty;
  const g = raw as Record<string, unknown>;
  const num = (v: unknown, max: number): number | null =>
    typeof v === "number" && Number.isFinite(v) && v > 0 && v <= max ? Math.round(v) : null;
  return {
    calories: num(g.calories, 20000),
    proteinG: num(g.protein_g, 2000),
    carbsG: num(g.carbs_g, 3000),
    fatG: num(g.fat_g, 2000),
  };
}

// ---------------------------------------------------------------------------
// Open Food Facts normalization
// ---------------------------------------------------------------------------

const clamp = (v: number, max: number): number | null => (v >= 0 && v <= max ? v : null);

function offNumber(v: unknown): number | null {
  if (typeof v === "number" && Number.isFinite(v)) return v;
  if (typeof v === "string") {
    const n = Number(v);
    return Number.isFinite(n) ? n : null;
  }
  return null;
}

/**
 * One OFF product → FoodHit. Prefers kcal fields, falls back to kJ (÷4.184).
 * Returns null for products without a usable name or any calorie figure —
 * a hit the diary can't count is noise, not a result.
 */
export function normalizeOffProduct(
  raw: unknown,
  source: "search" | "barcode" = "search",
): FoodHit | null {
  if (typeof raw !== "object" || raw === null) return null;
  const p = raw as Record<string, unknown>;

  const name =
    (typeof p.product_name === "string" && p.product_name.trim()) ||
    (typeof p.product_name_de === "string" && p.product_name_de.trim()) ||
    (typeof p.product_name_en === "string" && p.product_name_en.trim()) ||
    "";
  if (!name) return null;

  const n = (typeof p.nutriments === "object" && p.nutriments !== null
    ? p.nutriments
    : {}) as Record<string, unknown>;

  let kcal = offNumber(n["energy-kcal_100g"]);
  if (kcal === null) {
    const kj = offNumber(n["energy_100g"]);
    if (kj !== null) kcal = kj / 4.184;
  }
  if (kcal === null) return null;
  const calories = clamp(Math.round(kcal), 900);
  if (calories === null) return null;

  const macro = (key: string, max: number): number | null => {
    const v = offNumber(n[key]);
    return v === null ? null : clamp(round1(v), max);
  };

  let servingGrams = offNumber(p.serving_quantity);
  if (servingGrams === null && typeof p.serving_size === "string") {
    const m = /([\d.,]+)\s*(g|ml)/i.exec(p.serving_size);
    if (m?.[1]) servingGrams = offNumber(m[1].replace(",", "."));
  }
  if (servingGrams !== null && (servingGrams <= 0 || servingGrams > 5000)) {
    servingGrams = null;
  }

  const brands = typeof p.brands === "string" ? p.brands.split(",")[0]?.trim() : "";

  return {
    name: name.slice(0, 120),
    brand: brands ? brands.slice(0, 60) : null,
    barcode: typeof p.code === "string" && p.code.trim() ? p.code.trim() : null,
    per100g: {
      calories,
      proteinG: macro("proteins_100g", 100),
      carbsG: macro("carbohydrates_100g", 100),
      fatG: macro("fat_100g", 100),
    },
    servingGrams,
    source,
  };
}

/** OFF search response → deduped hit list. */
export function normalizeOffSearch(raw: unknown, limit = 20): FoodHit[] {
  if (typeof raw !== "object" || raw === null) return [];
  const products = (raw as Record<string, unknown>).products;
  if (!Array.isArray(products)) return [];
  const seen = new Set<string>();
  const hits: FoodHit[] = [];
  for (const product of products) {
    const hit = normalizeOffProduct(product);
    if (!hit) continue;
    const key = hit.barcode ?? `${hit.name}|${hit.brand ?? ""}`;
    if (seen.has(key)) continue;
    seen.add(key);
    hits.push(hit);
    if (hits.length >= limit) break;
  }
  return hits;
}

/** Compact quantity label for an entry row ("150 g", "2 × 30 g", "1 serving"). */
export function quantityLabel(entry: Pick<DiaryEntry, "quantity" | "unit" | "servingGrams">): string {
  if (entry.unit === "serving") {
    const q = entry.quantity === Math.round(entry.quantity) ? entry.quantity : round1(entry.quantity);
    if (entry.servingGrams !== null) return `${q} × ${round1(entry.servingGrams)} g`;
    return q === 1 ? "1 serving" : `${q} servings`;
  }
  return `${round1(entry.quantity)} ${entry.unit}`;
}
