import type { createServerSupabase } from "@/lib/supabase/server";
import { addDays } from "@/lib/dates";
import {
  getFitRequired,
  loadSatisfactionWindow,
} from "@/lib/server/satisfaction";
import type {
  StreakSummary,
  TodayData,
  TodayItem,
  WeekDay,
} from "@/lib/types/domain";

type Supabase = ReturnType<typeof createServerSupabase>;

function completedSet(value: unknown): Set<string> {
  return new Set(
    Array.isArray(value)
      ? value.filter((v): v is string => typeof v === "string")
      : [],
  );
}

export async function loadTodayData(
  supabase: Supabase,
  userId: string,
  todayIso: string,
): Promise<{ data: TodayData; onboarded: boolean }> {
  const [
    settingsRes,
    stepsRes,
    habitsRes,
    logsRes,
    sessionsRes,
    fitRes,
    streaksRes,
    fitRequired,
    pastWindow,
  ] = await Promise.all([
    supabase
      .from("user_settings")
      .select("onboarded_at")
      .eq("user_id", userId)
      .maybeSingle(),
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
      .from("style_items")
      .select("id")
      .eq("user_id", userId)
      .eq("type", "fit_of_day")
      .eq("item_date", todayIso)
      .maybeSingle(),
    supabase
      .from("streaks")
      .select("module, current_count, last_completed_date")
      .eq("user_id", userId),
    getFitRequired(supabase, userId),
    loadSatisfactionWindow(
      supabase,
      userId,
      addDays(todayIso, -6),
      addDays(todayIso, -1),
    ),
  ]);

  const completedByModule = new Map(
    (logsRes.data ?? []).map((r) => [r.module, completedSet(r.completed_items)]),
  );
  const skinDone = completedByModule.get("skin") ?? new Set<string>();
  const nutritionDone = completedByModule.get("nutrition") ?? new Set<string>();

  const steps = stepsRes.data ?? [];
  const amSteps = steps.filter((s) => s.time_of_day === "AM");
  const pmSteps = steps.filter((s) => s.time_of_day === "PM");
  const sessions = sessionsRes.data ?? [];
  const fitLogged = fitRes.data !== null;

  const items: TodayItem[] = [];

  if (fitRequired) {
    items.push({
      kind: "link",
      id: "style-fit",
      module: "style",
      title: "Log today’s fit",
      detail: fitLogged ? "Logged — tap to view" : "One photo, private",
      done: fitLogged,
      href: "/style",
      counts: true,
    });
  }

  // Today shows one aggregated check per routine (the locked design);
  // the write still stores per-step ids in daily_logs.completed_items.
  for (const [tod, todSteps] of [
    ["AM", amSteps],
    ["PM", pmSteps],
  ] as const) {
    if (todSteps.length === 0) continue;
    items.push({
      kind: "check",
      id: `skin-${tod}`,
      module: "skin",
      title: `${tod} routine`,
      detail: todSteps.map((s) => s.step_name).join(" · "),
      checked: todSteps.every((s) => skinDone.has(s.id)),
      target: "daily_log",
    });
  }

  items.push({
    kind: "link",
    id: "fitness-log",
    module: "fitness",
    title: "Log training",
    detail:
      sessions.length === 0
        ? "Rest days count too"
        : sessions
            .map((s) =>
              [s.activity_type ?? "Session", s.duration_minutes ? `${s.duration_minutes} min` : null]
                .filter(Boolean)
                .join(" · "),
            )
            .join(" — "),
    done: sessions.length > 0,
    href: "/fitness",
    counts: false,
  });

  for (const s of sessions) {
    items.push({
      kind: "check",
      id: s.id,
      module: "fitness",
      title: "Stretch after training",
      detail:
        [s.activity_type ?? "Session", s.duration_minutes ? `${s.duration_minutes} min` : null]
          .filter(Boolean)
          .join(" · ") || undefined,
      checked: s.mobility_done,
      target: "session_mobility",
    });
  }

  for (const h of habitsRes.data ?? []) {
    items.push({
      kind: "check",
      id: h.id,
      module: "nutrition",
      title: h.habit_name,
      checked: nutritionDone.has(h.id),
      target: "daily_log",
    });
  }

  // streaks.current_count includes today once satisfied; the client re-adds
  // today's live bump itself, so hand it the through-yesterday base.
  const baseStreaks: StreakSummary = {
    style: 0,
    skin: 0,
    fitness: 0,
    nutrition: 0,
    overall: 0,
  };
  for (const row of streaksRes.data ?? []) {
    const base =
      row.current_count - (row.last_completed_date === todayIso ? 1 : 0);
    baseStreaks[row.module] = Math.max(0, base);
  }

  const pastDays: WeekDay[] = Array.from({ length: 6 }, (_, i) => {
    const date = addDays(todayIso, i - 6);
    return {
      date,
      satisfaction: pastWindow.get(date) ?? {
        style: false,
        skin: false,
        fitness: false,
        nutrition: false,
      },
    };
  });

  return {
    data: { date: todayIso, live: true, items, baseStreaks, pastDays },
    onboarded: settingsRes.data?.onboarded_at != null,
  };
}
