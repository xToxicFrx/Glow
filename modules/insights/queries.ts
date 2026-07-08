import type { createServerSupabase } from "@/lib/supabase/server";
import { addDays } from "@/lib/dates";
import { loadSatisfactionWindow } from "@/lib/server/satisfaction";
import { weekdayCompletionRates, weekestDayFlag, alignToAxis } from "@/lib/insights";
import { MODULE_LABEL, MODULES } from "@/lib/types/domain";

type Supabase = ReturnType<typeof createServerSupabase>;

const WINDOW_DAYS = 90;
const WEEKDAY_NAMES = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];

export async function loadInsightsData(
  supabase: Supabase,
  userId: string,
  todayIso: string,
) {
  const fromIso = addDays(todayIso, -(WINDOW_DAYS - 1));

  const [satisfaction, bodyRes, nutritionRes, sessionsRes] = await Promise.all([
    loadSatisfactionWindow(supabase, userId, fromIso, todayIso),
    supabase
      .from("body_metrics")
      .select("log_date, weight_kg")
      .eq("user_id", userId)
      .gte("log_date", fromIso)
      .order("log_date"),
    supabase
      .from("nutrition_logs")
      .select("log_date, calories, protein_g, carbs_g, fat_g")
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

  // Weekly-pattern chart per module, plus a single neutral flag if one day
  // is a real, well-sampled outlier — never more than one, never alarmist.
  const weekdayByModule = Object.fromEntries(
    MODULES.map((m) => [m, weekdayCompletionRates(satisfaction, m)]),
  ) as Record<(typeof MODULES)[number], number[]>;

  const sampleSize = satisfaction.size;
  const flags = MODULES.map((m) => {
    const flag = weekestDayFlag(weekdayByModule[m], sampleSize);
    if (!flag) return null;
    return {
      module: m,
      label: MODULE_LABEL[m],
      weekdayName: WEEKDAY_NAMES[flag.weekday] ?? "",
      rate: flag.rate,
    };
  }).filter((f): f is NonNullable<typeof f> => f !== null);

  // Shared date axis for the numeric trend charts, sampled every 3rd day so
  // a 90-day line doesn't cram 90 points into a 320px-wide phone chart.
  const fullAxis = Array.from({ length: WINDOW_DAYS }, (_, i) => addDays(fromIso, i));
  const axis = fullAxis.filter((_, i) => i % 3 === 0 || i === fullAxis.length - 1);
  const axisLabels = axis.map((d) => d.slice(5).replace("-", "/"));

  const weight = alignToAxis(
    (bodyRes.data ?? []).map((r) => ({ date: r.log_date, value: r.weight_kg })),
    axis,
  );
  const calories = alignToAxis(
    (nutritionRes.data ?? []).map((r) => ({ date: r.log_date, value: r.calories })),
    axis,
  );
  const protein = alignToAxis(
    (nutritionRes.data ?? []).map((r) => ({ date: r.log_date, value: r.protein_g })),
    axis,
  );
  const carbs = alignToAxis(
    (nutritionRes.data ?? []).map((r) => ({ date: r.log_date, value: r.carbs_g })),
    axis,
  );
  const fat = alignToAxis(
    (nutritionRes.data ?? []).map((r) => ({ date: r.log_date, value: r.fat_g })),
    axis,
  );

  // Best-effort strength trend: whichever exercise has the most logged sets
  // in the window, plotted as max weight per session date.
  const sessions = sessionsRes.data ?? [];
  const sessionDateById = new Map(sessions.map((s) => [s.id, s.session_date]));
  let topExercise: { exerciseName: string; points: { date: string; value: number }[] } | null =
    null;

  if (sessions.length > 0) {
    const { data: sets } = await supabase
      .from("fitness_sets")
      .select("session_id, exercise_name, weight_kg")
      .eq("user_id", userId)
      .in(
        "session_id",
        sessions.map((s) => s.id),
      );

    const byExercise = new Map<string, Map<string, number>>();
    for (const row of sets ?? []) {
      if (row.weight_kg === null) continue;
      const date = sessionDateById.get(row.session_id);
      if (!date) continue;
      const perDate = byExercise.get(row.exercise_name) ?? new Map<string, number>();
      perDate.set(date, Math.max(perDate.get(date) ?? 0, row.weight_kg));
      byExercise.set(row.exercise_name, perDate);
    }

    let bestCount = 0;
    for (const [name, perDate] of byExercise) {
      if (perDate.size > bestCount) {
        bestCount = perDate.size;
        topExercise = {
          exerciseName: name,
          points: [...perDate.entries()]
            .map(([date, value]) => ({ date, value }))
            .sort((a, b) => a.date.localeCompare(b.date)),
        };
      }
    }
  }

  const exerciseTrend = topExercise
    ? {
        exerciseName: topExercise.exerciseName,
        values: alignToAxis(topExercise.points, axis),
      }
    : null;

  return {
    sampleSize,
    weekdayByModule,
    flags,
    axisLabels,
    weight,
    calories,
    macros: { protein, carbs, fat },
    exerciseTrend,
  };
}
