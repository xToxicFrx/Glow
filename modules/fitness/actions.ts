"use server";

import { revalidatePath } from "next/cache";
import { fail, ok, requireUser, type ActionResult } from "@/lib/server/require-user";
import { recomputeStreaks } from "@/lib/server/satisfaction";

const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;

type StageMeta = { name: string; notes: string };

function cleanName(name: string, max = 80): string {
  const n = name.trim();
  if (!n || n.length > max) throw new Error("Invalid name");
  return n;
}

export async function addSession(input: {
  date: string;
  sessionDate: string;
  activity: string;
  durationMinutes: number | null;
  notes: string;
}): Promise<ActionResult> {
  try {
    if (!ISO_DATE.test(input.date) || !ISO_DATE.test(input.sessionDate)) {
      throw new Error("Invalid date");
    }
    const duration =
      input.durationMinutes !== null &&
      Number.isInteger(input.durationMinutes) &&
      input.durationMinutes >= 1 &&
      input.durationMinutes <= 1440
        ? input.durationMinutes
        : null;

    const { supabase, user } = await requireUser();
    const { error } = await supabase.from("fitness_sessions").insert({
      user_id: user.id,
      session_date: input.sessionDate,
      activity_type: cleanName(input.activity),
      duration_minutes: duration,
      notes: input.notes.trim() || null,
    });
    if (error) throw error;

    // A new session changes the day's stretch requirement.
    await recomputeStreaks(supabase, user.id, input.date);
    revalidatePath("/fitness");
    revalidatePath("/today");
    return ok(null);
  } catch (e) {
    return fail(e);
  }
}

export async function deleteSession(input: {
  date: string;
  id: string;
}): Promise<ActionResult> {
  try {
    if (!ISO_DATE.test(input.date)) throw new Error("Invalid date");
    const { supabase, user } = await requireUser();
    const { error } = await supabase
      .from("fitness_sessions")
      .delete()
      .eq("id", input.id)
      .eq("user_id", user.id);
    if (error) throw error;

    await recomputeStreaks(supabase, user.id, input.date);
    revalidatePath("/fitness");
    revalidatePath("/today");
    return ok(null);
  } catch (e) {
    return fail(e);
  }
}

export async function addGoal(input: {
  name: string;
  stageNames: string[];
}): Promise<ActionResult> {
  try {
    const stages: StageMeta[] = input.stageNames
      .map((s) => s.trim())
      .filter((s) => s.length > 0 && s.length <= 80)
      .slice(0, 50)
      .map((name) => ({ name, notes: "" }));
    if (stages.length === 0) throw new Error("Add at least one stage");

    const { supabase, user } = await requireUser();
    const { error } = await supabase.from("fitness_goals").insert({
      user_id: user.id,
      skill_name: cleanName(input.name),
      total_stages: stages.length,
      current_stage: 1,
      stages,
    });
    if (error) throw error;
    revalidatePath("/fitness");
    return ok(null);
  } catch (e) {
    return fail(e);
  }
}

export async function setGoalStage(input: {
  id: string;
  stage: number;
}): Promise<ActionResult> {
  try {
    const { supabase, user } = await requireUser();
    const { data: goal, error: goalError } = await supabase
      .from("fitness_goals")
      .select("total_stages, current_stage")
      .eq("id", input.id)
      .eq("user_id", user.id)
      .single();
    if (goalError) throw goalError;

    const stage = Math.min(Math.max(1, Math.round(input.stage)), goal.total_stages);
    const { error } = await supabase
      .from("fitness_goals")
      .update({
        current_stage: stage,
        achieved_at: stage === goal.total_stages ? new Date().toISOString() : null,
        // Reset the clock only when the stage actually moves — so the adaptive
        // nudge measures time on the *current* stage, not any edit.
        ...(stage !== goal.current_stage
          ? { stage_started_at: new Date().toISOString() }
          : {}),
      })
      .eq("id", input.id)
      .eq("user_id", user.id);
    if (error) throw error;
    revalidatePath("/fitness");
    return ok(null);
  } catch (e) {
    return fail(e);
  }
}

export async function updateGoalStageMeta(input: {
  id: string;
  index: number;
  name: string;
  notes: string;
}): Promise<ActionResult> {
  try {
    const { supabase, user } = await requireUser();
    const { data: goal, error: goalError } = await supabase
      .from("fitness_goals")
      .select("stages, total_stages")
      .eq("id", input.id)
      .eq("user_id", user.id)
      .single();
    if (goalError) throw goalError;

    const stages = (Array.isArray(goal.stages) ? goal.stages : []) as StageMeta[];
    if (input.index < 0 || input.index >= goal.total_stages) {
      throw new Error("Invalid stage");
    }
    const nextStages = Array.from({ length: goal.total_stages }, (_, i) => {
      const existing = stages[i] ?? { name: `Stage ${i + 1}`, notes: "" };
      if (i !== input.index) return existing;
      return {
        name: cleanName(input.name),
        notes: input.notes.trim().slice(0, 500),
      };
    });

    const { error } = await supabase
      .from("fitness_goals")
      .update({ stages: nextStages })
      .eq("id", input.id)
      .eq("user_id", user.id);
    if (error) throw error;
    revalidatePath("/fitness");
    return ok(null);
  } catch (e) {
    return fail(e);
  }
}

function cleanSetNumber(value: number | null, min: number, max: number): number | null {
  if (value === null) return null;
  if (!Number.isFinite(value) || value < min || value > max) {
    throw new Error("Value out of range");
  }
  return Math.round(value * 100) / 100;
}

/** Appends a set (reps/weight) for an exercise to an existing session. */
export async function addSet(input: {
  sessionId: string;
  exerciseName: string;
  reps: number | null;
  weightKg: number | null;
}): Promise<ActionResult> {
  try {
    const { supabase, user } = await requireUser();
    const exerciseName = cleanName(input.exerciseName, 60);

    const { data: existing, error: existingError } = await supabase
      .from("fitness_sets")
      .select("set_order")
      .eq("session_id", input.sessionId)
      .eq("user_id", user.id)
      .eq("exercise_name", exerciseName)
      .order("set_order", { ascending: false })
      .limit(1);
    if (existingError) throw existingError;

    const nextOrder = (existing?.[0]?.set_order ?? -1) + 1;
    const { error } = await supabase.from("fitness_sets").insert({
      user_id: user.id,
      session_id: input.sessionId,
      exercise_name: exerciseName,
      set_order: nextOrder,
      reps: cleanSetNumber(input.reps, 0, 1000),
      weight_kg: cleanSetNumber(input.weightKg, 0, 1000),
    });
    if (error) throw error;
    revalidatePath("/fitness");
    revalidatePath("/insights");
    return ok(null);
  } catch (e) {
    return fail(e);
  }
}

export async function deleteSet(input: { id: string }): Promise<ActionResult> {
  try {
    const { supabase, user } = await requireUser();
    const { error } = await supabase
      .from("fitness_sets")
      .delete()
      .eq("id", input.id)
      .eq("user_id", user.id);
    if (error) throw error;
    revalidatePath("/fitness");
    revalidatePath("/insights");
    return ok(null);
  } catch (e) {
    return fail(e);
  }
}

export async function deleteGoal(input: { id: string }): Promise<ActionResult> {
  try {
    const { supabase, user } = await requireUser();
    const { error } = await supabase
      .from("fitness_goals")
      .delete()
      .eq("id", input.id)
      .eq("user_id", user.id);
    if (error) throw error;
    revalidatePath("/fitness");
    return ok(null);
  } catch (e) {
    return fail(e);
  }
}
