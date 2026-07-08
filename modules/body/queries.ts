import type { createServerSupabase } from "@/lib/supabase/server";
import { addDays } from "@/lib/dates";

type Supabase = ReturnType<typeof createServerSupabase>;

export type BodyMetricEntry = {
  date: string;
  weightKg: number | null;
  waistCm: number | null;
  chestCm: number | null;
  hipCm: number | null;
  notes: string | null;
};

export async function loadBodyData(
  supabase: Supabase,
  userId: string,
  todayIso: string,
) {
  const [settingsRes, todayRes, recentRes] = await Promise.all([
    supabase
      .from("user_settings")
      .select("height_cm")
      .eq("user_id", userId)
      .maybeSingle(),
    supabase
      .from("body_metrics")
      .select("weight_kg, waist_cm, chest_cm, hip_cm, notes")
      .eq("user_id", userId)
      .eq("log_date", todayIso)
      .maybeSingle(),
    supabase
      .from("body_metrics")
      .select("log_date, weight_kg, waist_cm, chest_cm, hip_cm, notes")
      .eq("user_id", userId)
      .gte("log_date", addDays(todayIso, -90))
      .order("log_date", { ascending: true }),
  ]);

  const today: BodyMetricEntry | null = todayRes.data
    ? {
        date: todayIso,
        weightKg: todayRes.data.weight_kg,
        waistCm: todayRes.data.waist_cm,
        chestCm: todayRes.data.chest_cm,
        hipCm: todayRes.data.hip_cm,
        notes: todayRes.data.notes,
      }
    : null;

  const recent: BodyMetricEntry[] = (recentRes.data ?? []).map((r) => ({
    date: r.log_date,
    weightKg: r.weight_kg,
    waistCm: r.waist_cm,
    chestCm: r.chest_cm,
    hipCm: r.hip_cm,
    notes: r.notes,
  }));

  return {
    heightCm: settingsRes.data?.height_cm ?? null,
    today,
    recent,
  };
}
