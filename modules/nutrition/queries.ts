import type { createServerSupabase } from "@/lib/supabase/server";

type Supabase = ReturnType<typeof createServerSupabase>;

export type NutritionHabit = { id: string; name: string };
export type NutritionLogEntry = {
  calories: number | null;
  proteinG: number | null;
  carbsG: number | null;
  fatG: number | null;
  notes: string | null;
};

export async function loadNutritionData(
  supabase: Supabase,
  userId: string,
  todayIso: string,
) {
  const [habitsRes, logRes] = await Promise.all([
    supabase
      .from("nutrition_habits")
      .select("id, habit_name")
      .eq("user_id", userId)
      .eq("active", true)
      .order("sort_order"),
    supabase
      .from("nutrition_logs")
      .select("calories, protein_g, carbs_g, fat_g, notes")
      .eq("user_id", userId)
      .eq("log_date", todayIso)
      .maybeSingle(),
  ]);

  const habits: NutritionHabit[] = (habitsRes.data ?? []).map((h) => ({
    id: h.id,
    name: h.habit_name,
  }));

  const todayLog: NutritionLogEntry | null = logRes.data
    ? {
        calories: logRes.data.calories,
        proteinG: logRes.data.protein_g,
        carbsG: logRes.data.carbs_g,
        fatG: logRes.data.fat_g,
        notes: logRes.data.notes,
      }
    : null;

  return { habits, todayLog };
}
