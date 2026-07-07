"use server";

import { revalidatePath } from "next/cache";
import { fail, ok, requireUser, type ActionResult } from "@/lib/server/require-user";
import { recomputeStreaks } from "@/lib/server/satisfaction";

const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;

function assertDate(date: string) {
  if (!ISO_DATE.test(date)) throw new Error("Invalid date");
}

function asStringArray(value: unknown): string[] {
  return Array.isArray(value)
    ? value.filter((v): v is string => typeof v === "string")
    : [];
}

/**
 * Toggle a whole AM/PM routine on Today. Stores per-step ids in
 * daily_logs.completed_items; the required_items snapshot freezes at the
 * day's first write (docs/PROPOSAL.md §2).
 */
export async function toggleSkinRoutine(input: {
  date: string;
  timeOfDay: "AM" | "PM";
  checked: boolean;
}): Promise<ActionResult> {
  try {
    assertDate(input.date);
    if (input.timeOfDay !== "AM" && input.timeOfDay !== "PM") {
      throw new Error("Invalid routine");
    }
    const { supabase, user } = await requireUser();

    const { data: steps, error: stepsError } = await supabase
      .from("skin_routine_steps")
      .select("id, time_of_day")
      .eq("user_id", user.id)
      .eq("active", true);
    if (stepsError) throw stepsError;

    const allIds = (steps ?? []).map((s) => s.id);
    const todIds = (steps ?? [])
      .filter((s) => s.time_of_day === input.timeOfDay)
      .map((s) => s.id);

    const { data: existing } = await supabase
      .from("daily_logs")
      .select("required_items, completed_items")
      .eq("user_id", user.id)
      .eq("log_date", input.date)
      .eq("module", "skin")
      .maybeSingle();

    const required = existing ? asStringArray(existing.required_items) : allIds;
    const completed = new Set(asStringArray(existing?.completed_items));
    for (const id of todIds) {
      if (input.checked) completed.add(id);
      else completed.delete(id);
    }

    const { error } = await supabase.from("daily_logs").upsert(
      {
        user_id: user.id,
        log_date: input.date,
        module: "skin",
        required_items: required,
        completed_items: [...completed],
      },
      { onConflict: "user_id,log_date,module" },
    );
    if (error) throw error;

    await recomputeStreaks(supabase, user.id, input.date);
    revalidatePath("/today");
    return ok(null);
  } catch (e) {
    return fail(e);
  }
}

export async function toggleHabit(input: {
  date: string;
  habitId: string;
  checked: boolean;
}): Promise<ActionResult> {
  try {
    assertDate(input.date);
    const { supabase, user } = await requireUser();

    const { data: habits, error: habitsError } = await supabase
      .from("nutrition_habits")
      .select("id")
      .eq("user_id", user.id)
      .eq("active", true);
    if (habitsError) throw habitsError;
    const allIds = (habits ?? []).map((h) => h.id);

    const { data: existing } = await supabase
      .from("daily_logs")
      .select("required_items, completed_items")
      .eq("user_id", user.id)
      .eq("log_date", input.date)
      .eq("module", "nutrition")
      .maybeSingle();

    const required = existing ? asStringArray(existing.required_items) : allIds;
    const completed = new Set(asStringArray(existing?.completed_items));
    if (input.checked) completed.add(input.habitId);
    else completed.delete(input.habitId);

    const { error } = await supabase.from("daily_logs").upsert(
      {
        user_id: user.id,
        log_date: input.date,
        module: "nutrition",
        required_items: required,
        completed_items: [...completed],
      },
      { onConflict: "user_id,log_date,module" },
    );
    if (error) throw error;

    await recomputeStreaks(supabase, user.id, input.date);
    revalidatePath("/today");
    return ok(null);
  } catch (e) {
    return fail(e);
  }
}

export async function toggleSessionMobility(input: {
  sessionId: string;
  done: boolean;
  date: string;
}): Promise<ActionResult> {
  try {
    assertDate(input.date);
    const { supabase, user } = await requireUser();

    const { error } = await supabase
      .from("fitness_sessions")
      .update({ mobility_done: input.done })
      .eq("id", input.sessionId)
      .eq("user_id", user.id);
    if (error) throw error;

    await recomputeStreaks(supabase, user.id, input.date);
    revalidatePath("/today");
    revalidatePath("/fitness");
    return ok(null);
  } catch (e) {
    return fail(e);
  }
}
