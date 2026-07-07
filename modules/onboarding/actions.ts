"use server";

import { revalidatePath } from "next/cache";
import { fail, ok, requireUser, type ActionResult } from "@/lib/server/require-user";
import { recomputeStreaks } from "@/lib/server/satisfaction";

const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;
const MAX_ITEMS = 20;
const MAX_LENGTH = 80;

function cleanNames(names: string[]): string[] {
  return names
    .map((n) => n.trim())
    .filter((n) => n.length > 0 && n.length <= MAX_LENGTH)
    .slice(0, MAX_ITEMS);
}

/** Seed the per-user templates picked at first launch (spec §7.1). Idempotent. */
export async function completeOnboarding(input: {
  date: string;
  amSteps: string[];
  pmSteps: string[];
  habits: string[];
  fitDaily: boolean;
}): Promise<ActionResult> {
  try {
    if (!ISO_DATE.test(input.date)) throw new Error("Invalid date");
    const { supabase, user } = await requireUser();

    const { data: settings } = await supabase
      .from("user_settings")
      .select("onboarded_at")
      .eq("user_id", user.id)
      .maybeSingle();
    if (settings?.onboarded_at) return ok(null);

    const am = cleanNames(input.amSteps);
    const pm = cleanNames(input.pmSteps);
    const habits = cleanNames(input.habits);

    if (am.length + pm.length > 0) {
      const { error } = await supabase.from("skin_routine_steps").insert([
        ...am.map((step_name, i) => ({
          user_id: user.id,
          time_of_day: "AM" as const,
          step_name,
          step_order: i,
        })),
        ...pm.map((step_name, i) => ({
          user_id: user.id,
          time_of_day: "PM" as const,
          step_name,
          step_order: i,
        })),
      ]);
      if (error) throw error;
    }

    if (habits.length > 0) {
      const { error } = await supabase.from("nutrition_habits").insert(
        habits.map((habit_name, i) => ({
          user_id: user.id,
          habit_name,
          sort_order: i,
        })),
      );
      if (error) throw error;
    }

    const { error: settingsError } = await supabase.from("user_settings").upsert({
      user_id: user.id,
      settings: { style_fit_daily: input.fitDaily },
      onboarded_at: new Date().toISOString(),
    });
    if (settingsError) throw settingsError;

    await recomputeStreaks(supabase, user.id, input.date);
    revalidatePath("/today");
    return ok(null);
  } catch (e) {
    return fail(e);
  }
}
