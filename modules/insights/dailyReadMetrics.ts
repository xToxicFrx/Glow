import type { createServerSupabase } from "@/lib/supabase/server";
import { addDays } from "@/lib/dates";

type Supabase = ReturnType<typeof createServerSupabase>;

export type Spark = { label: string; unit: string; values: number[] };
export type DailyReadMetrics = {
  weight: Spark | null;
  calories: Spark | null;
  lift: Spark | null;
};

const LOOKBACK_DAYS = 45;
const MAX_POINTS = 10;

/**
 * Small recent numeric series for the daily read's sparklines — the user's own
 * logged weight, calories, and most-logged lift. Deliberately compact (last few
 * logged points, gaps skipped) since a sparkline is a rough shape, not a chart.
 * Kept separate from the cached read text: metrics stay live as you log.
 */
export async function loadDailyReadMetrics(
  supabase: Supabase,
  userId: string,
  todayIso: string,
): Promise<DailyReadMetrics> {
  const fromIso = addDays(todayIso, -(LOOKBACK_DAYS - 1));

  const [bodyRes, nutritionRes, sessionsRes] = await Promise.all([
    supabase
      .from("body_metrics")
      .select("log_date, weight_kg")
      .eq("user_id", userId)
      .gte("log_date", fromIso)
      .order("log_date"),
    supabase
      .from("nutrition_logs")
      .select("log_date, calories")
      .eq("user_id", userId)
      .gte("log_date", fromIso)
      .order("log_date"),
    supabase
      .from("fitness_sessions")
      .select("id, session_date")
      .eq("user_id", userId)
      .gte("session_date", fromIso)
      .order("session_date"),
  ]);

  const weightVals = (bodyRes.data ?? [])
    .map((r) => r.weight_kg)
    .filter((v): v is number => typeof v === "number");
  const calorieVals = (nutritionRes.data ?? [])
    .map((r) => r.calories)
    .filter((v): v is number => typeof v === "number");

  const weight =
    weightVals.length >= 2
      ? { label: "Weight", unit: "kg", values: weightVals.slice(-MAX_POINTS) }
      : null;
  const calories =
    calorieVals.length >= 2
      ? { label: "Calories", unit: "", values: calorieVals.slice(-MAX_POINTS) }
      : null;

  const lift = await loadLiftSpark(supabase, userId, sessionsRes.data ?? []);

  return { weight, calories, lift };
}

async function loadLiftSpark(
  supabase: Supabase,
  userId: string,
  sessions: { id: string; session_date: string }[],
): Promise<Spark | null> {
  if (sessions.length === 0) return null;
  const dateById = new Map(sessions.map((s) => [s.id, s.session_date]));

  const { data: sets } = await supabase
    .from("fitness_sets")
    .select("session_id, exercise_name, weight_kg")
    .eq("user_id", userId)
    .in(
      "session_id",
      sessions.map((s) => s.id),
    );

  // Pick the most-logged exercise, then its best weight per session date.
  const counts = new Map<string, number>();
  const bestByDate = new Map<string, Map<string, number>>();
  for (const row of sets ?? []) {
    counts.set(row.exercise_name, (counts.get(row.exercise_name) ?? 0) + 1);
    if (row.weight_kg === null) continue;
    const date = dateById.get(row.session_id);
    if (!date) continue;
    const perDate = bestByDate.get(row.exercise_name) ?? new Map<string, number>();
    perDate.set(date, Math.max(perDate.get(date) ?? 0, row.weight_kg));
    bestByDate.set(row.exercise_name, perDate);
  }

  let bestName: string | null = null;
  let bestCount = 0;
  for (const [name, count] of counts) {
    if (count > bestCount) {
      bestCount = count;
      bestName = name;
    }
  }
  if (!bestName) return null;

  const perDate = bestByDate.get(bestName);
  if (!perDate || perDate.size < 2) return null;

  const values = [...perDate.entries()]
    .sort((a, b) => a[0].localeCompare(b[0]))
    .map(([, v]) => v)
    .slice(-MAX_POINTS);

  return { label: bestName, unit: "kg", values };
}
