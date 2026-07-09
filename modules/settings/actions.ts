"use server";

import { revalidatePath } from "next/cache";
import { fail, ok, requireUser, type ActionResult } from "@/lib/server/require-user";
import { recomputeStreaks } from "@/lib/server/satisfaction";

const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;

/** Whether "log today's fit" is part of the daily streak (user_settings.settings). */
export async function setFitRequired(input: {
  date: string;
  required: boolean;
}): Promise<ActionResult> {
  try {
    if (!ISO_DATE.test(input.date)) throw new Error("Invalid date");
    const { supabase, user } = await requireUser();

    const { data: row } = await supabase
      .from("user_settings")
      .select("settings")
      .eq("user_id", user.id)
      .maybeSingle();
    const settings =
      row?.settings && typeof row.settings === "object" && !Array.isArray(row.settings)
        ? (row.settings as Record<string, unknown>)
        : {};

    const { error } = await supabase.from("user_settings").upsert({
      user_id: user.id,
      settings: { ...settings, style_fit_daily: input.required },
    });
    if (error) throw error;

    await recomputeStreaks(supabase, user.id, input.date);
    revalidatePath("/today");
    revalidatePath("/settings/daily");
    return ok(null);
  } catch (e) {
    return fail(e);
  }
}

const HHMM = /^([01]\d|2[0-3]):[0-5]\d$/;

/**
 * Persist the evening-reminder preference (user_settings.settings). The actual
 * scheduling is a device-side local notification (lib/reminders.ts) — this just
 * stores the user's choice so the toggle reflects it across sessions.
 */
export async function setEveningReminder(input: {
  enabled: boolean;
  time: string;
}): Promise<ActionResult> {
  try {
    if (!HHMM.test(input.time)) throw new Error("Invalid time");
    const { supabase, user } = await requireUser();

    const { data: row } = await supabase
      .from("user_settings")
      .select("settings")
      .eq("user_id", user.id)
      .maybeSingle();
    const settings =
      row?.settings && typeof row.settings === "object" && !Array.isArray(row.settings)
        ? (row.settings as Record<string, unknown>)
        : {};

    const { error } = await supabase.from("user_settings").upsert({
      user_id: user.id,
      settings: {
        ...settings,
        reminder_evening: { enabled: input.enabled, time: input.time },
      },
    });
    if (error) throw error;

    revalidatePath("/settings/daily");
    return ok(null);
  } catch (e) {
    return fail(e);
  }
}
