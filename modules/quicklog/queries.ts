import type { createServerSupabase } from "@/lib/supabase/server";
import { addDays } from "@/lib/dates";
import type { QuickLogContext, QuickLogSet } from "@/lib/quickLog";

type Supabase = ReturnType<typeof createServerSupabase>;

function completedSet(value: unknown): Set<string> {
  return new Set(
    Array.isArray(value)
      ? value.filter((v): v is string => typeof v === "string")
      : [],
  );
}

/**
 * One pass over everything the Quick Log sheet prefills from: today's
 * checklist state plus the most recent numeric entries (last session with
 * sets, last calories/macros, last weight) as draft starting values.
 */
export async function loadQuickLogContext(
  supabase: Supabase,
  userId: string,
  todayIso: string,
): Promise<QuickLogContext> {
  const [
    stepsRes,
    habitsRes,
    logsRes,
    todaySessionsRes,
    lastSessionRes,
    todayNutRes,
    lastNutRes,
    todayBodyRes,
    lastBodyRes,
  ] = await Promise.all([
    supabase
      .from("skin_routine_steps")
      .select("id, time_of_day, step_name")
      .eq("user_id", userId)
      .eq("active", true)
      .order("time_of_day")
      .order("step_order"),
    supabase
      .from("nutrition_habits")
      .select("id, habit_name")
      .eq("user_id", userId)
      .eq("active", true)
      .order("sort_order"),
    supabase
      .from("daily_logs")
      .select("module, completed_items")
      .eq("user_id", userId)
      .eq("log_date", todayIso),
    supabase
      .from("fitness_sessions")
      .select("id, activity_type, duration_minutes, mobility_done")
      .eq("user_id", userId)
      .eq("session_date", todayIso)
      .order("created_at"),
    supabase
      .from("fitness_sessions")
      .select("id, session_date, activity_type, duration_minutes")
      .eq("user_id", userId)
      .lt("session_date", todayIso)
      .order("session_date", { ascending: false })
      .order("created_at", { ascending: false })
      .limit(1),
    supabase
      .from("nutrition_logs")
      .select("calories, protein_g, carbs_g, fat_g")
      .eq("user_id", userId)
      .eq("log_date", todayIso)
      .maybeSingle(),
    supabase
      .from("nutrition_logs")
      .select("log_date, calories, protein_g, carbs_g, fat_g")
      .eq("user_id", userId)
      .lt("log_date", todayIso)
      .gte("log_date", addDays(todayIso, -14))
      .order("log_date", { ascending: false })
      .limit(1),
    supabase
      .from("body_metrics")
      .select("weight_kg")
      .eq("user_id", userId)
      .eq("log_date", todayIso)
      .maybeSingle(),
    supabase
      .from("body_metrics")
      .select("log_date, weight_kg")
      .eq("user_id", userId)
      .lt("log_date", todayIso)
      .gte("log_date", addDays(todayIso, -90))
      .not("weight_kg", "is", null)
      .order("log_date", { ascending: false })
      .limit(1),
  ]);

  const completedByModule = new Map(
    (logsRes.data ?? []).map((r) => [r.module, completedSet(r.completed_items)]),
  );
  const skinDone = completedByModule.get("skin") ?? new Set<string>();
  const nutritionDone = completedByModule.get("nutrition") ?? new Set<string>();

  const steps = stepsRes.data ?? [];
  const routine = (tod: "AM" | "PM") => {
    const mine = steps.filter((s) => s.time_of_day === tod);
    if (mine.length === 0) return null;
    return {
      steps: mine.map((s) => s.step_name),
      done: mine.every((s) => skinDone.has(s.id)),
    };
  };

  const last = lastSessionRes.data?.[0] ?? null;
  let lastSessionSets: QuickLogSet[] = [];
  if (last) {
    const setsRes = await supabase
      .from("fitness_sets")
      .select("exercise_name, set_order, reps, weight_kg")
      .eq("user_id", userId)
      .eq("session_id", last.id)
      .order("exercise_name")
      .order("set_order");
    lastSessionSets = (setsRes.data ?? []).map((s) => ({
      exercise: s.exercise_name,
      reps: s.reps,
      weightKg: s.weight_kg,
    }));
  }

  const lastNut = lastNutRes.data?.[0] ?? null;
  const lastBody = lastBodyRes.data?.[0] ?? null;

  return {
    date: todayIso,
    skin: { am: routine("AM"), pm: routine("PM") },
    habits: (habitsRes.data ?? []).map((h) => ({
      id: h.id,
      name: h.habit_name,
      checked: nutritionDone.has(h.id),
    })),
    stretch: (todaySessionsRes.data ?? []).map((s) => ({
      sessionId: s.id,
      label:
        [s.activity_type ?? "Session", s.duration_minutes ? `${s.duration_minutes} min` : null]
          .filter(Boolean)
          .join(" · "),
      done: s.mobility_done,
    })),
    lastSession: last
      ? {
          date: last.session_date,
          activity: last.activity_type,
          durationMinutes: last.duration_minutes,
          sets: lastSessionSets,
        }
      : null,
    todaySessionCount: (todaySessionsRes.data ?? []).length,
    lastNutrition: lastNut
      ? {
          date: lastNut.log_date,
          numbers: {
            calories: lastNut.calories,
            proteinG: lastNut.protein_g,
            carbsG: lastNut.carbs_g,
            fatG: lastNut.fat_g,
          },
        }
      : null,
    todayNutrition: todayNutRes.data
      ? {
          calories: todayNutRes.data.calories,
          proteinG: todayNutRes.data.protein_g,
          carbsG: todayNutRes.data.carbs_g,
          fatG: todayNutRes.data.fat_g,
        }
      : null,
    lastWeight:
      lastBody && lastBody.weight_kg !== null
        ? { date: lastBody.log_date, weightKg: lastBody.weight_kg }
        : null,
    todayWeightKg: todayBodyRes.data?.weight_kg ?? null,
  };
}
