import type { createServerSupabase } from "@/lib/supabase/server";
import { addDays } from "@/lib/dates";
import {
  parseNutritionGoals,
  type DiaryEntry,
  type FoodHit,
  type MealId,
  type NutritionGoals,
} from "@/lib/nutritionDiary";

type Supabase = ReturnType<typeof createServerSupabase>;

type EntryRow = {
  id: string;
  meal: string;
  food_name: string;
  brand: string | null;
  quantity: number;
  unit: string;
  serving_grams: number | null;
  calories: number | null;
  protein_g: number | null;
  carbs_g: number | null;
  fat_g: number | null;
  source: string;
};

export type RecentFood = {
  foodName: string;
  brand: string | null;
  barcode: string | null;
  quantity: number;
  unit: DiaryEntry["unit"];
  servingGrams: number | null;
  nutrients: DiaryEntry["nutrients"];
  source: DiaryEntry["source"];
};

export type DiaryData = {
  /** false until the v1.3 migration has been applied to the database. */
  ready: boolean;
  entries: DiaryEntry[];
  recents: RecentFood[];
  customFoods: FoodHit[];
  goals: NutritionGoals;
};

function toEntry(row: EntryRow): DiaryEntry {
  return {
    id: row.id,
    meal: row.meal as MealId,
    foodName: row.food_name,
    brand: row.brand,
    quantity: row.quantity,
    unit: row.unit as DiaryEntry["unit"],
    servingGrams: row.serving_grams,
    nutrients: {
      calories: row.calories,
      proteinG: row.protein_g,
      carbsG: row.carbs_g,
      fatG: row.fat_g,
    },
    source: row.source as DiaryEntry["source"],
  };
}

export async function loadDiaryData(
  supabase: Supabase,
  userId: string,
  dateIso: string,
): Promise<DiaryData> {
  const [entriesRes, recentRes, customRes, settingsRes] = await Promise.all([
    supabase
      .from("nutrition_entries")
      .select(
        "id, meal, food_name, brand, quantity, unit, serving_grams, calories, protein_g, carbs_g, fat_g, source",
      )
      .eq("user_id", userId)
      .eq("log_date", dateIso)
      .order("created_at"),
    supabase
      .from("nutrition_entries")
      .select(
        "food_name, brand, barcode, quantity, unit, serving_grams, calories, protein_g, carbs_g, fat_g, source, created_at",
      )
      .eq("user_id", userId)
      .gte("log_date", addDays(dateIso, -30))
      .order("created_at", { ascending: false })
      .limit(60),
    supabase
      .from("custom_foods")
      .select(
        "id, name, brand, barcode, calories_100g, protein_100g, carbs_100g, fat_100g, serving_grams",
      )
      .eq("user_id", userId)
      .order("created_at", { ascending: false })
      .limit(50),
    supabase.from("user_settings").select("settings").eq("user_id", userId).maybeSingle(),
  ]);

  // "relation does not exist" (42P01) → migration not applied yet; the page
  // shows a setup card instead of crashing.
  if (entriesRes.error?.code === "42P01") {
    return {
      ready: false,
      entries: [],
      recents: [],
      customFoods: [],
      goals: parseNutritionGoals(settingsRes.data?.settings),
    };
  }
  if (entriesRes.error) throw entriesRes.error;

  const seen = new Set<string>();
  const recents: RecentFood[] = [];
  for (const row of recentRes.data ?? []) {
    const key = `${row.food_name}|${row.brand ?? ""}`;
    if (seen.has(key)) continue;
    seen.add(key);
    recents.push({
      foodName: row.food_name,
      brand: row.brand,
      barcode: row.barcode,
      quantity: row.quantity,
      unit: row.unit as DiaryEntry["unit"],
      servingGrams: row.serving_grams,
      nutrients: {
        calories: row.calories,
        proteinG: row.protein_g,
        carbsG: row.carbs_g,
        fatG: row.fat_g,
      },
      source: row.source as DiaryEntry["source"],
    });
    if (recents.length >= 12) break;
  }

  const customFoods: FoodHit[] = (customRes.data ?? []).map((f) => ({
    name: f.name,
    brand: f.brand,
    barcode: f.barcode,
    per100g: {
      calories: f.calories_100g,
      proteinG: f.protein_100g,
      carbsG: f.carbs_100g,
      fatG: f.fat_100g,
    },
    servingGrams: f.serving_grams,
    source: "custom" as const,
    customFoodId: f.id,
  }));

  return {
    ready: true,
    entries: (entriesRes.data ?? []).map((r) => toEntry(r as EntryRow)),
    recents,
    customFoods,
    goals: parseNutritionGoals(settingsRes.data?.settings),
  };
}
