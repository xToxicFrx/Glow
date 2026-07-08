"use server";

import { revalidatePath } from "next/cache";
import { fail, ok, requireUser, type ActionResult } from "@/lib/server/require-user";

const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;

function cleanNumber(
  value: number | null,
  min: number,
  max: number,
): number | null {
  if (value === null) return null;
  if (!Number.isFinite(value) || value < min || value > max) {
    throw new Error("Value out of range");
  }
  return Math.round(value * 10) / 10;
}

export async function setHeight(input: { heightCm: number | null }): Promise<ActionResult> {
  try {
    const { supabase, user } = await requireUser();
    const heightCm = cleanNumber(input.heightCm, 50, 260);

    const { error } = await supabase
      .from("user_settings")
      .upsert({ user_id: user.id, height_cm: heightCm });
    if (error) throw error;

    revalidatePath("/nutrition");
    revalidatePath("/insights");
    return ok(null);
  } catch (e) {
    return fail(e);
  }
}

export async function logBodyMetrics(input: {
  date: string;
  weightKg: number | null;
  waistCm: number | null;
  chestCm: number | null;
  hipCm: number | null;
  notes: string;
}): Promise<ActionResult> {
  try {
    if (!ISO_DATE.test(input.date)) throw new Error("Invalid date");
    const { supabase, user } = await requireUser();

    const { error } = await supabase.from("body_metrics").upsert(
      {
        user_id: user.id,
        log_date: input.date,
        weight_kg: cleanNumber(input.weightKg, 20, 400),
        waist_cm: cleanNumber(input.waistCm, 30, 300),
        chest_cm: cleanNumber(input.chestCm, 30, 300),
        hip_cm: cleanNumber(input.hipCm, 30, 300),
        notes: input.notes.trim().slice(0, 500) || null,
      },
      { onConflict: "user_id,log_date" },
    );
    if (error) throw error;

    revalidatePath("/nutrition");
    revalidatePath("/insights");
    return ok(null);
  } catch (e) {
    return fail(e);
  }
}
