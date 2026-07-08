"use server";

import { revalidatePath } from "next/cache";
import { fail, ok, requireUser, type ActionResult } from "@/lib/server/require-user";
import { recomputeStreaks } from "@/lib/server/satisfaction";

const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;

function cleanName(name: string): string {
  const n = name.trim();
  if (!n || n.length > 80) throw new Error("Invalid name");
  return n;
}

async function afterHabitChange(
  supabase: Awaited<ReturnType<typeof requireUser>>["supabase"],
  userId: string,
  date: string,
) {
  if (!ISO_DATE.test(date)) throw new Error("Invalid date");
  await recomputeStreaks(supabase, userId, date);
  revalidatePath("/nutrition");
  revalidatePath("/settings/nutrition");
  revalidatePath("/today");
}

async function activeHabitIds(
  supabase: Awaited<ReturnType<typeof requireUser>>["supabase"],
  userId: string,
) {
  const { data, error } = await supabase
    .from("nutrition_habits")
    .select("id")
    .eq("user_id", userId)
    .eq("active", true)
    .order("sort_order");
  if (error) throw error;
  return (data ?? []).map((r) => r.id);
}

export async function addHabit(input: {
  date: string;
  name: string;
}): Promise<ActionResult> {
  try {
    const { supabase, user } = await requireUser();
    const ids = await activeHabitIds(supabase, user.id);
    const { error } = await supabase.from("nutrition_habits").insert({
      user_id: user.id,
      habit_name: cleanName(input.name),
      sort_order: ids.length,
    });
    if (error) throw error;
    await afterHabitChange(supabase, user.id, input.date);
    return ok(null);
  } catch (e) {
    return fail(e);
  }
}

/** Appends several habits at once — used by the AI plan generator to save a whole draft in one write. */
export async function addHabits(input: {
  date: string;
  names: string[];
}): Promise<ActionResult> {
  try {
    const { supabase, user } = await requireUser();
    const names = input.names.map((n) => cleanName(n)).slice(0, 20);
    if (names.length === 0) throw new Error("Nothing to add");
    const ids = await activeHabitIds(supabase, user.id);
    const { error } = await supabase.from("nutrition_habits").insert(
      names.map((habit_name, i) => ({
        user_id: user.id,
        habit_name,
        sort_order: ids.length + i,
      })),
    );
    if (error) throw error;
    await afterHabitChange(supabase, user.id, input.date);
    return ok(null);
  } catch (e) {
    return fail(e);
  }
}

export async function renameHabit(input: {
  date: string;
  id: string;
  name: string;
}): Promise<ActionResult> {
  try {
    const { supabase, user } = await requireUser();
    const { error } = await supabase
      .from("nutrition_habits")
      .update({ habit_name: cleanName(input.name) })
      .eq("id", input.id)
      .eq("user_id", user.id);
    if (error) throw error;
    revalidatePath("/nutrition");
    revalidatePath("/settings/nutrition");
    revalidatePath("/today");
    return ok(null);
  } catch (e) {
    return fail(e);
  }
}

export async function moveHabit(input: {
  date: string;
  id: string;
  direction: "up" | "down";
}): Promise<ActionResult> {
  try {
    const { supabase, user } = await requireUser();
    const ids = await activeHabitIds(supabase, user.id);
    const from = ids.indexOf(input.id);
    const to = input.direction === "up" ? from - 1 : from + 1;
    if (from === -1 || to < 0 || to >= ids.length) return ok(null);
    const next = [...ids];
    const [moved] = next.splice(from, 1);
    if (moved === undefined) return ok(null);
    next.splice(to, 0, moved);
    for (const [i, id] of next.entries()) {
      const { error } = await supabase
        .from("nutrition_habits")
        .update({ sort_order: i })
        .eq("id", id)
        .eq("user_id", user.id);
      if (error) throw error;
    }
    revalidatePath("/nutrition");
    revalidatePath("/settings/nutrition");
    revalidatePath("/today");
    return ok(null);
  } catch (e) {
    return fail(e);
  }
}

/** Soft-remove: past daily_logs reference habit ids. */
export async function removeHabit(input: {
  date: string;
  id: string;
}): Promise<ActionResult> {
  try {
    const { supabase, user } = await requireUser();
    const { error } = await supabase
      .from("nutrition_habits")
      .update({ active: false })
      .eq("id", input.id)
      .eq("user_id", user.id);
    if (error) throw error;
    await afterHabitChange(supabase, user.id, input.date);
    return ok(null);
  } catch (e) {
    return fail(e);
  }
}

function cleanMacro(value: number | null, max: number): number | null {
  if (value === null) return null;
  if (!Number.isFinite(value) || value < 0 || value > max) {
    throw new Error("Value out of range");
  }
  return Math.round(value);
}

/**
 * Daily calorie/macro entry (v1.1 pivot) — one upsert per day, independent
 * of the habit checkboxes above. All fields optional: log whatever you
 * tracked, leave the rest null.
 */
export async function logNutritionNumbers(input: {
  date: string;
  calories: number | null;
  proteinG: number | null;
  carbsG: number | null;
  fatG: number | null;
  notes: string;
}): Promise<ActionResult> {
  try {
    if (!ISO_DATE.test(input.date)) throw new Error("Invalid date");
    const { supabase, user } = await requireUser();

    const { error } = await supabase.from("nutrition_logs").upsert(
      {
        user_id: user.id,
        log_date: input.date,
        calories: cleanMacro(input.calories, 20000),
        protein_g: cleanMacro(input.proteinG, 2000),
        carbs_g: cleanMacro(input.carbsG, 3000),
        fat_g: cleanMacro(input.fatG, 2000),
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
