"use server";

import { revalidatePath } from "next/cache";
import { fail, ok, requireUser, type ActionResult } from "@/lib/server/require-user";
import { recomputeStreaks } from "@/lib/server/satisfaction";

const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;
const CATEGORIES = ["cleanser", "moisturizer", "spf", "other"] as const;
type Category = (typeof CATEGORIES)[number];

function cleanName(name: string): string {
  const n = name.trim();
  if (!n || n.length > 80) throw new Error("Invalid name");
  return n;
}

// Template edits change what "done" means, so streaks are recomputed with
// the client's current date after every one.
async function afterTemplateChange(
  supabase: Awaited<ReturnType<typeof requireUser>>["supabase"],
  userId: string,
  date: string,
) {
  if (!ISO_DATE.test(date)) throw new Error("Invalid date");
  await recomputeStreaks(supabase, userId, date);
  revalidatePath("/skin");
  revalidatePath("/settings/skin");
  revalidatePath("/today");
}

/** Rewrite step_order for a time-of-day to match an ordered id list. */
async function normalizeOrder(
  supabase: Awaited<ReturnType<typeof requireUser>>["supabase"],
  userId: string,
  orderedIds: string[],
) {
  for (const [i, id] of orderedIds.entries()) {
    const { error } = await supabase
      .from("skin_routine_steps")
      .update({ step_order: i })
      .eq("id", id)
      .eq("user_id", userId);
    if (error) throw error;
  }
}

async function activeSteps(
  supabase: Awaited<ReturnType<typeof requireUser>>["supabase"],
  userId: string,
  timeOfDay: "AM" | "PM",
) {
  const { data, error } = await supabase
    .from("skin_routine_steps")
    .select("id")
    .eq("user_id", userId)
    .eq("time_of_day", timeOfDay)
    .eq("active", true)
    .order("step_order");
  if (error) throw error;
  return (data ?? []).map((r) => r.id);
}

export async function addSkinStep(input: {
  date: string;
  timeOfDay: "AM" | "PM";
  name: string;
}): Promise<ActionResult> {
  try {
    const { supabase, user } = await requireUser();
    const ids = await activeSteps(supabase, user.id, input.timeOfDay);
    const { error } = await supabase.from("skin_routine_steps").insert({
      user_id: user.id,
      time_of_day: input.timeOfDay,
      step_name: cleanName(input.name),
      step_order: ids.length,
    });
    if (error) throw error;
    await afterTemplateChange(supabase, user.id, input.date);
    return ok(null);
  } catch (e) {
    return fail(e);
  }
}

/** Appends several steps at once — used by the AI plan generator to save a whole draft in one write. */
export async function addSkinSteps(input: {
  date: string;
  timeOfDay: "AM" | "PM";
  names: string[];
}): Promise<ActionResult> {
  try {
    const { supabase, user } = await requireUser();
    const names = input.names.map((n) => cleanName(n)).slice(0, 20);
    if (names.length === 0) throw new Error("Nothing to add");
    const ids = await activeSteps(supabase, user.id, input.timeOfDay);
    const { error } = await supabase.from("skin_routine_steps").insert(
      names.map((step_name, i) => ({
        user_id: user.id,
        time_of_day: input.timeOfDay,
        step_name,
        step_order: ids.length + i,
      })),
    );
    if (error) throw error;
    await afterTemplateChange(supabase, user.id, input.date);
    return ok(null);
  } catch (e) {
    return fail(e);
  }
}

export async function renameSkinStep(input: {
  date: string;
  id: string;
  name: string;
}): Promise<ActionResult> {
  try {
    const { supabase, user } = await requireUser();
    const { error } = await supabase
      .from("skin_routine_steps")
      .update({ step_name: cleanName(input.name) })
      .eq("id", input.id)
      .eq("user_id", user.id);
    if (error) throw error;
    revalidatePath("/skin");
    revalidatePath("/settings/skin");
    revalidatePath("/today");
    return ok(null);
  } catch (e) {
    return fail(e);
  }
}

export async function moveSkinStep(input: {
  date: string;
  id: string;
  timeOfDay: "AM" | "PM";
  direction: "up" | "down";
}): Promise<ActionResult> {
  try {
    const { supabase, user } = await requireUser();
    const ids = await activeSteps(supabase, user.id, input.timeOfDay);
    const from = ids.indexOf(input.id);
    const to = input.direction === "up" ? from - 1 : from + 1;
    if (from === -1 || to < 0 || to >= ids.length) return ok(null);
    const next = [...ids];
    const [moved] = next.splice(from, 1);
    if (moved === undefined) return ok(null);
    next.splice(to, 0, moved);
    await normalizeOrder(supabase, user.id, next);
    revalidatePath("/skin");
    revalidatePath("/settings/skin");
    revalidatePath("/today");
    return ok(null);
  } catch (e) {
    return fail(e);
  }
}

/** Soft-remove: past daily_logs reference step ids and must stay resolvable. */
export async function removeSkinStep(input: {
  date: string;
  id: string;
}): Promise<ActionResult> {
  try {
    const { supabase, user } = await requireUser();
    const { error } = await supabase
      .from("skin_routine_steps")
      .update({ active: false })
      .eq("id", input.id)
      .eq("user_id", user.id);
    if (error) throw error;
    await afterTemplateChange(supabase, user.id, input.date);
    return ok(null);
  } catch (e) {
    return fail(e);
  }
}

export async function addSkinProduct(input: {
  name: string;
  category: string | null;
  startedOn: string | null;
}): Promise<ActionResult> {
  try {
    const { supabase, user } = await requireUser();
    const category = CATEGORIES.includes(input.category as Category)
      ? (input.category as Category)
      : null;
    const startedOn =
      input.startedOn && ISO_DATE.test(input.startedOn) ? input.startedOn : null;
    const { error } = await supabase.from("skin_products").insert({
      user_id: user.id,
      name: cleanName(input.name),
      category,
      started_on: startedOn,
    });
    if (error) throw error;
    revalidatePath("/skin");
    return ok(null);
  } catch (e) {
    return fail(e);
  }
}

export async function deleteSkinProduct(input: { id: string }): Promise<ActionResult> {
  try {
    const { supabase, user } = await requireUser();
    const { error } = await supabase
      .from("skin_products")
      .delete()
      .eq("id", input.id)
      .eq("user_id", user.id);
    if (error) throw error;
    revalidatePath("/skin");
    return ok(null);
  } catch (e) {
    return fail(e);
  }
}
