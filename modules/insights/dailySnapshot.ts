import type { createServerSupabase } from "@/lib/supabase/server";
import { addDays } from "@/lib/dates";
import { loadSatisfactionWindow } from "@/lib/server/satisfaction";
import { weekdayCompletionRates, weekestDayFlag } from "@/lib/insights";
import {
  MODULE_LABEL,
  MODULES,
  type ModuleId,
  type StreakModule,
} from "@/lib/types/domain";

type Supabase = ReturnType<typeof createServerSupabase>;

// Long enough that weekday patterns have ~8 samples per day, short enough to
// stay "recent" — the daily read is about the last week or two, with the
// weekday flag drawing on a bit more history.
const WINDOW_DAYS = 56;
const WEEKDAY_NAMES = [
  "Sunday",
  "Monday",
  "Tuesday",
  "Wednesday",
  "Thursday",
  "Friday",
  "Saturday",
];

export type DailySnapshot = {
  today: string;
  weekday: string;
  windowDays: number;
  modules: {
    id: ModuleId;
    label: string;
    last7: number;
    last14: number;
    doneToday: boolean;
    slipDay: string | null;
  }[];
  streaks: { module: StreakModule; current: number }[];
  nutrition: {
    daysLoggedLast7: number;
    loggedToday: boolean;
    latestCalories: number | null;
    latestProteinG: number | null;
  } | null;
  weight: {
    direction: "up" | "down" | "steady";
    changeKg: number;
    spanDays: number;
    latestKg: number;
  } | null;
  fitness: {
    sessionsLast7: number;
    sessionsLast14: number;
    topExercise: { name: string; latestBestKg: number | null } | null;
  };
};

/** Latest value of a field across rows that actually have it (rows are ordered oldest→newest). */
function latestNonNull<T extends Record<string, unknown>>(
  rows: T[],
  key: keyof T,
): number | null {
  for (let i = rows.length - 1; i >= 0; i--) {
    const v = rows[i]?.[key];
    if (typeof v === "number") return v;
  }
  return null;
}

/**
 * Assemble a compact, cross-module picture of the user's OWN recent data — the
 * only input the daily read is allowed to reflect. Deliberately small: counts
 * and directions, not full series, so it's cheap to hash and cheap to send.
 */
export async function buildDailySnapshot(
  supabase: Supabase,
  userId: string,
  todayIso: string,
): Promise<DailySnapshot> {
  const fromIso = addDays(todayIso, -(WINDOW_DAYS - 1));
  const last7From = addDays(todayIso, -6);
  const last14From = addDays(todayIso, -13);

  const [satisfaction, streaksRes, nutritionRes, bodyRes, sessionsRes] =
    await Promise.all([
      loadSatisfactionWindow(supabase, userId, fromIso, todayIso),
      supabase
        .from("streaks")
        .select("module, current_count")
        .eq("user_id", userId),
      supabase
        .from("nutrition_logs")
        .select("log_date, calories, protein_g")
        .eq("user_id", userId)
        .gte("log_date", last7From)
        .order("log_date"),
      supabase
        .from("body_metrics")
        .select("log_date, weight_kg")
        .eq("user_id", userId)
        .gte("log_date", last14From)
        .order("log_date"),
      supabase
        .from("fitness_sessions")
        .select("id, session_date")
        .eq("user_id", userId)
        .gte("session_date", last14From)
        .order("session_date"),
    ]);

  const countSatisfied = (m: ModuleId, windowFrom: string) => {
    let n = 0;
    for (let iso = windowFrom; iso <= todayIso; iso = addDays(iso, 1)) {
      if (satisfaction.get(iso)?.[m]) n++;
    }
    return n;
  };

  const sampleSize = satisfaction.size;
  const modules = MODULES.map((m) => {
    const flag = weekestDayFlag(weekdayCompletionRates(satisfaction, m), sampleSize);
    return {
      id: m,
      label: MODULE_LABEL[m],
      last7: countSatisfied(m, last7From),
      last14: countSatisfied(m, last14From),
      doneToday: satisfaction.get(todayIso)?.[m] ?? false,
      slipDay: flag ? (WEEKDAY_NAMES[flag.weekday] ?? null) : null,
    };
  });

  const streakByModule = new Map(
    (streaksRes.data ?? []).map((r) => [r.module, r.current_count]),
  );
  const streaks = (["style", "skin", "fitness", "nutrition", "overall"] as const).map(
    (module) => ({ module, current: streakByModule.get(module) ?? 0 }),
  );

  const nutritionRows = nutritionRes.data ?? [];
  const nutrition =
    nutritionRows.length > 0
      ? {
          daysLoggedLast7: new Set(nutritionRows.map((r) => r.log_date)).size,
          loggedToday: nutritionRows.some((r) => r.log_date === todayIso),
          latestCalories: latestNonNull(nutritionRows, "calories"),
          latestProteinG: latestNonNull(nutritionRows, "protein_g"),
        }
      : null;

  const weightRows = (bodyRes.data ?? []).filter(
    (r): r is { log_date: string; weight_kg: number } =>
      typeof r.weight_kg === "number",
  );
  let weight: DailySnapshot["weight"] = null;
  if (weightRows.length >= 2) {
    const first = weightRows[0]!;
    const last = weightRows[weightRows.length - 1]!;
    const changeKg = Math.round((last.weight_kg - first.weight_kg) * 10) / 10;
    weight = {
      direction: Math.abs(changeKg) < 0.5 ? "steady" : changeKg > 0 ? "up" : "down",
      changeKg,
      spanDays:
        (Date.parse(last.log_date) - Date.parse(first.log_date)) / 86_400_000,
      latestKg: last.weight_kg,
    };
  }

  const sessions = sessionsRes.data ?? [];
  const sessionsLast7 = sessions.filter((s) => s.session_date >= last7From).length;

  let topExercise: DailySnapshot["fitness"]["topExercise"] = null;
  if (sessions.length > 0) {
    const dateById = new Map(sessions.map((s) => [s.id, s.session_date]));
    const { data: sets } = await supabase
      .from("fitness_sets")
      .select("session_id, exercise_name, weight_kg")
      .eq("user_id", userId)
      .in(
        "session_id",
        sessions.map((s) => s.id),
      );

    const counts = new Map<string, number>();
    for (const row of sets ?? []) {
      counts.set(row.exercise_name, (counts.get(row.exercise_name) ?? 0) + 1);
    }
    let bestName: string | null = null;
    let bestCount = 0;
    for (const [name, count] of counts) {
      if (count > bestCount) {
        bestCount = count;
        bestName = name;
      }
    }

    if (bestName) {
      // Best weight on the most recent date this exercise was logged.
      let latestDate = "";
      let latestBestKg: number | null = null;
      for (const row of sets ?? []) {
        if (row.exercise_name !== bestName || row.weight_kg === null) continue;
        const date = dateById.get(row.session_id) ?? "";
        if (date > latestDate) {
          latestDate = date;
          latestBestKg = row.weight_kg;
        } else if (date === latestDate) {
          latestBestKg = Math.max(latestBestKg ?? 0, row.weight_kg);
        }
      }
      topExercise = { name: bestName, latestBestKg };
    }
  }

  return {
    today: todayIso,
    weekday: WEEKDAY_NAMES[new Date(todayIso + "T00:00:00").getDay()] ?? "",
    windowDays: WINDOW_DAYS,
    modules,
    streaks,
    nutrition,
    weight,
    fitness: { sessionsLast7, sessionsLast14: sessions.length, topExercise },
  };
}

/**
 * Guard against spending a generation on someone with nothing to analyze yet.
 * A handful of logged signals in the last week is the floor for a read that
 * isn't just manufactured filler.
 */
export function hasEnoughData(s: DailySnapshot): boolean {
  const moduleDays = s.modules.reduce((acc, m) => acc + m.last7, 0);
  const signals =
    moduleDays +
    (s.nutrition?.daysLoggedLast7 ?? 0) +
    s.fitness.sessionsLast7 +
    (s.weight ? 1 : 0);
  return signals >= 3;
}
