import type { createServerSupabase } from "@/lib/supabase/server";
import { addDays } from "@/lib/dates";
import {
  computeStreaks,
  daySatisfaction,
  type StreakComputation,
} from "@/lib/streaks";
import type { DaySatisfaction, ModuleId } from "@/lib/types/domain";

type Supabase = ReturnType<typeof createServerSupabase>;

/** How far back streaks are reconstructed (docs/PROPOSAL.md §3). */
const STREAK_WINDOW_DAYS = 400;

function asStringArray(value: unknown): string[] {
  return Array.isArray(value) ? value.filter((v): v is string => typeof v === "string") : [];
}

export async function getFitRequired(supabase: Supabase, userId: string) {
  const { data } = await supabase
    .from("user_settings")
    .select("settings")
    .eq("user_id", userId)
    .maybeSingle();
  const settings = (data?.settings ?? {}) as Record<string, unknown>;
  return settings.style_fit_daily !== false;
}

/**
 * Rebuild per-day satisfaction for [from..to] from the real tables.
 * For days with a daily_logs row the frozen required_items snapshot applies;
 * days without one are measured against the currently active template —
 * the closest available truth (docs/PROPOSAL.md §2).
 */
export async function loadSatisfactionWindow(
  supabase: Supabase,
  userId: string,
  fromIso: string,
  toIso: string,
): Promise<Map<string, DaySatisfaction>> {
  const [logsRes, sessionsRes, fitsRes, stepsRes, habitsRes, fitRequired] =
    await Promise.all([
      supabase
        .from("daily_logs")
        .select("log_date, module, required_items, completed_items")
        .eq("user_id", userId)
        .gte("log_date", fromIso)
        .lte("log_date", toIso),
      supabase
        .from("fitness_sessions")
        .select("session_date, mobility_done")
        .eq("user_id", userId)
        .gte("session_date", fromIso)
        .lte("session_date", toIso),
      supabase
        .from("style_items")
        .select("item_date")
        .eq("user_id", userId)
        .eq("type", "fit_of_day")
        .gte("item_date", fromIso)
        .lte("item_date", toIso),
      supabase
        .from("skin_routine_steps")
        .select("id")
        .eq("user_id", userId)
        .eq("active", true),
      supabase
        .from("nutrition_habits")
        .select("id")
        .eq("user_id", userId)
        .eq("active", true),
      getFitRequired(supabase, userId),
    ]);

  const activeStepIds = (stepsRes.data ?? []).map((r) => r.id);
  const activeHabitIds = (habitsRes.data ?? []).map((r) => r.id);

  const logByDateModule = new Map<
    string,
    { required: string[]; completed: string[] }
  >();
  for (const row of logsRes.data ?? []) {
    logByDateModule.set(`${row.log_date}:${row.module}`, {
      required: asStringArray(row.required_items),
      completed: asStringArray(row.completed_items),
    });
  }

  const sessionsByDate = new Map<string, { mobilityDone: boolean }[]>();
  for (const row of sessionsRes.data ?? []) {
    const list = sessionsByDate.get(row.session_date) ?? [];
    list.push({ mobilityDone: row.mobility_done });
    sessionsByDate.set(row.session_date, list);
  }

  const fitDates = new Set((fitsRes.data ?? []).map((r) => r.item_date));

  const map = new Map<string, DaySatisfaction>();
  for (let iso = fromIso; iso <= toIso; iso = addDays(iso, 1)) {
    const checklistDay = (module: "skin" | "nutrition", activeIds: string[]) => {
      const log = logByDateModule.get(`${iso}:${module}`);
      return {
        requiredStepIds: log?.required ?? activeIds,
        completedStepIds: log?.completed ?? [],
      };
    };
    const skin = checklistDay("skin", activeStepIds);
    const nutrition = checklistDay("nutrition", activeHabitIds);

    map.set(
      iso,
      daySatisfaction({
        skin,
        nutrition: {
          requiredHabitIds: nutrition.requiredStepIds,
          completedHabitIds: nutrition.completedStepIds,
        },
        fitness: { sessions: sessionsByDate.get(iso) ?? [] },
        style: { fitLogged: fitDates.has(iso), fitRequired },
      }),
    );
  }
  return map;
}

/**
 * Recompute all five streak rows from history and store them (streaks is a
 * cache, never source of truth). Call after any write that can change a
 * day's satisfaction. `todayIso` comes from the client — the device owns
 * the day boundary (docs/PROPOSAL.md §4.2).
 */
export async function recomputeStreaks(
  supabase: Supabase,
  userId: string,
  todayIso: string,
): Promise<StreakComputation> {
  const fromIso = addDays(todayIso, -(STREAK_WINDOW_DAYS - 1));
  const satisfaction = await loadSatisfactionWindow(
    supabase,
    userId,
    fromIso,
    todayIso,
  );
  const days = Array.from(
    { length: STREAK_WINDOW_DAYS },
    (_, i) => addDays(fromIso, i),
  );
  const computed = computeStreaks(satisfaction, days);

  const { data: existing } = await supabase
    .from("streaks")
    .select("module, longest_count")
    .eq("user_id", userId);
  const longestByModule = new Map(
    (existing ?? []).map((r) => [r.module, r.longest_count]),
  );

  const rows = (Object.keys(computed) as (keyof StreakComputation)[]).map(
    (module) => ({
      user_id: userId,
      module,
      current_count: computed[module].current,
      longest_count: Math.max(
        longestByModule.get(module) ?? 0,
        computed[module].current,
      ),
      last_completed_date: computed[module].lastCompleted,
    }),
  );

  await supabase.from("streaks").upsert(rows, { onConflict: "user_id,module" });
  return computed;
}

export type { ModuleId };
