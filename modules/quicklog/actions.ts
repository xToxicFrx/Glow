"use server";

import { revalidatePath } from "next/cache";
import { fail, ok, requireUser, type ActionResult } from "@/lib/server/require-user";
import { recomputeStreaks } from "@/lib/server/satisfaction";
import { loadQuickLogContext } from "@/modules/quicklog/queries";
import {
  QUICK_LOG_BOUNDS,
  type QuickLogContext,
  type QuickLogSave,
} from "@/lib/quickLog";

const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;

function asStringArray(value: unknown): string[] {
  return Array.isArray(value)
    ? value.filter((v): v is string => typeof v === "string")
    : [];
}

function cleanInt(value: number | null, min: number, max: number): number | null {
  if (value === null) return null;
  if (!Number.isFinite(value) || value < min || value > max) {
    throw new Error("Value out of range");
  }
  return Math.round(value);
}

export type QuickLogContextResult = {
  context: QuickLogContext;
  /** Whether the voice/text AI parse endpoint is configured. */
  aiEnabled: boolean;
};

export async function getQuickLogContext(input: {
  date: string;
}): Promise<ActionResult<QuickLogContextResult>> {
  try {
    if (!ISO_DATE.test(input.date)) throw new Error("Invalid date");
    const { supabase, user } = await requireUser();
    const context = await loadQuickLogContext(supabase, user.id, input.date);
    return ok({ context, aiEnabled: Boolean(process.env.OPENAI_API_KEY) });
  } catch (e) {
    return fail(e);
  }
}

type Supabase = Awaited<ReturnType<typeof requireUser>>["supabase"];

/**
 * Write one module's daily_logs row from the sheet's checked state. Keeps
 * the frozen required_items snapshot when the day already has a row
 * (docs/PROPOSAL.md §2).
 */
async function upsertDailyLog(
  supabase: Supabase,
  userId: string,
  date: string,
  module: "skin" | "nutrition",
  activeIds: string[],
  completed: string[],
) {
  const { data: existing } = await supabase
    .from("daily_logs")
    .select("required_items")
    .eq("user_id", userId)
    .eq("log_date", date)
    .eq("module", module)
    .maybeSingle();

  const { error } = await supabase.from("daily_logs").upsert(
    {
      user_id: userId,
      log_date: date,
      module,
      required_items: existing ? asStringArray(existing.required_items) : activeIds,
      completed_items: completed,
    },
    { onConflict: "user_id,log_date,module" },
  );
  if (error) throw error;
}

/**
 * Apply a confirmed Quick Log draft in one batch: routine/habit checks,
 * stretch flags, a new training session with its sets, the day's
 * calories/macros, and the day's weight — then recompute streaks once.
 * Only sections the user included arrive non-null; upserts keep re-saving
 * idempotent. Existing notes and measurements the sheet doesn't edit are
 * preserved, never wiped.
 */
export async function saveQuickLog(save: QuickLogSave): Promise<ActionResult> {
  try {
    if (!ISO_DATE.test(save.date)) throw new Error("Invalid date");
    const { supabase, user } = await requireUser();

    if (save.skinAm !== null || save.skinPm !== null) {
      const { data: steps, error } = await supabase
        .from("skin_routine_steps")
        .select("id, time_of_day")
        .eq("user_id", user.id)
        .eq("active", true);
      if (error) throw error;
      const all = steps ?? [];
      if (all.length > 0) {
        const completed = new Set<string>();
        for (const s of all) {
          const done = s.time_of_day === "AM" ? save.skinAm : save.skinPm;
          if (done) completed.add(s.id);
        }
        await upsertDailyLog(
          supabase,
          user.id,
          save.date,
          "skin",
          all.map((s) => s.id),
          [...completed],
        );
      }
    }

    if (save.habitIds !== null) {
      const { data: habits, error } = await supabase
        .from("nutrition_habits")
        .select("id")
        .eq("user_id", user.id)
        .eq("active", true);
      if (error) throw error;
      const activeIds = (habits ?? []).map((h) => h.id);
      const active = new Set(activeIds);
      await upsertDailyLog(
        supabase,
        user.id,
        save.date,
        "nutrition",
        activeIds,
        save.habitIds.filter((id) => active.has(id)),
      );
    }

    for (const s of save.stretch.slice(0, 20)) {
      const { error } = await supabase
        .from("fitness_sessions")
        .update({ mobility_done: s.done })
        .eq("id", s.sessionId)
        .eq("user_id", user.id);
      if (error) throw error;
    }

    if (save.training) {
      const activity = save.training.activity.trim().slice(0, 80);
      if (!activity) throw new Error("Training needs an activity");
      const { data: session, error } = await supabase
        .from("fitness_sessions")
        .insert({
          user_id: user.id,
          session_date: save.date,
          activity_type: activity,
          duration_minutes: cleanInt(
            save.training.durationMinutes,
            1,
            QUICK_LOG_BOUNDS.durationMax,
          ),
          notes: null,
        })
        .select("id")
        .single();
      if (error) throw error;

      const orderByExercise = new Map<string, number>();
      const rows = save.training.sets
        .slice(0, QUICK_LOG_BOUNDS.maxSets)
        .flatMap((set) => {
          const exercise = set.exercise.trim().slice(0, 60);
          if (!exercise) return [];
          const order = orderByExercise.get(exercise) ?? 0;
          orderByExercise.set(exercise, order + 1);
          return [
            {
              user_id: user.id,
              session_id: session.id,
              exercise_name: exercise,
              set_order: order,
              reps: cleanInt(set.reps, 0, QUICK_LOG_BOUNDS.repsMax),
              weight_kg:
                set.weightKg === null
                  ? null
                  : Math.round(
                      Math.min(Math.max(set.weightKg, 0), QUICK_LOG_BOUNDS.setWeightMax) * 100,
                    ) / 100,
            },
          ];
        });
      if (rows.length > 0) {
        const { error: setsError } = await supabase.from("fitness_sets").insert(rows);
        if (setsError) throw setsError;
      }
    }

    if (save.nutrition) {
      const { data: existing } = await supabase
        .from("nutrition_logs")
        .select("notes")
        .eq("user_id", user.id)
        .eq("log_date", save.date)
        .maybeSingle();
      const { error } = await supabase.from("nutrition_logs").upsert(
        {
          user_id: user.id,
          log_date: save.date,
          calories: cleanInt(save.nutrition.calories, 0, QUICK_LOG_BOUNDS.calories),
          protein_g: cleanInt(save.nutrition.proteinG, 0, QUICK_LOG_BOUNDS.proteinG),
          carbs_g: cleanInt(save.nutrition.carbsG, 0, QUICK_LOG_BOUNDS.carbsG),
          fat_g: cleanInt(save.nutrition.fatG, 0, QUICK_LOG_BOUNDS.fatG),
          notes: existing?.notes ?? null,
        },
        { onConflict: "user_id,log_date" },
      );
      if (error) throw error;
    }

    if (save.weightKg !== null) {
      if (
        !Number.isFinite(save.weightKg) ||
        save.weightKg < QUICK_LOG_BOUNDS.weightKgMin ||
        save.weightKg > QUICK_LOG_BOUNDS.weightKgMax
      ) {
        throw new Error("Value out of range");
      }
      const { data: existing } = await supabase
        .from("body_metrics")
        .select("waist_cm, chest_cm, hip_cm, notes")
        .eq("user_id", user.id)
        .eq("log_date", save.date)
        .maybeSingle();
      const { error } = await supabase.from("body_metrics").upsert(
        {
          user_id: user.id,
          log_date: save.date,
          weight_kg: Math.round(save.weightKg * 10) / 10,
          waist_cm: existing?.waist_cm ?? null,
          chest_cm: existing?.chest_cm ?? null,
          hip_cm: existing?.hip_cm ?? null,
          notes: existing?.notes ?? null,
        },
        { onConflict: "user_id,log_date" },
      );
      if (error) throw error;
    }

    await recomputeStreaks(supabase, user.id, save.date);
    revalidatePath("/today");
    revalidatePath("/fitness");
    revalidatePath("/nutrition");
    revalidatePath("/insights");
    return ok(null);
  } catch (e) {
    return fail(e);
  }
}
