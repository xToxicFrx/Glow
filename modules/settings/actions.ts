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
