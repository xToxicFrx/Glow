"use server";

import OpenAI from "openai";
import { zodResponseFormat } from "openai/helpers/zod";
import { z } from "zod";
import { cookies } from "next/headers";
import { requireUser, fail, ok, type ActionResult } from "@/lib/server/require-user";
import type { Json } from "@/lib/types/database";
import { todayInTimeZone } from "@/lib/dates";
import {
  buildDailySnapshot,
  hasEnoughData,
  type DailySnapshot,
} from "@/modules/insights/dailySnapshot";
import {
  loadDailyReadMetrics,
  type DailyReadMetrics,
} from "@/modules/insights/dailyReadMetrics";
import {
  signatureOf,
  isNutritionPrescription,
  normalizeApply,
  type DailyReadContent,
  type DailyReadSuggestion,
  type DailyReadApply,
} from "@/lib/dailyRead";
import { addHabits } from "@/modules/nutrition/actions";
import { addSkinSteps } from "@/modules/skin/actions";

export type DailyReadResult =
  | { status: "ready"; content: DailyReadContent; metrics: DailyReadMetrics }
  | { status: "insufficient" };

// Any structured-outputs-capable OpenAI model works; swap here to change it.
const MODEL = "gpt-4o";
const MAX_OBSERVATIONS = 3;

const ModuleEnum = z.enum(["style", "skin", "fitness", "nutrition", "overall"]);
// Flat apply shape (enum discriminator + label): OpenAI strict mode handles an
// enum + string cleanly, and normalizeApply turns it into a typed action.
const ApplySchema = z.object({
  kind: z.enum(["none", "nutrition_habit", "skin_step_am", "skin_step_pm"]),
  label: z.string(),
});
// No array min/max here: OpenAI strict structured outputs reject
// minItems/maxItems, so the 1–3 bound is enforced in code after parsing.
const DailyReadSchema = z.object({
  headline: z.string(),
  observations: z.array(z.object({ module: ModuleEnum, text: z.string() })),
  suggestion: z
    .object({ module: ModuleEnum, text: z.string(), apply: ApplySchema })
    .nullable(),
});

const SYSTEM_PROMPT = `You write a short, calm "daily read" for one person using Glow, a personal
habit tracker. You're handed a compact snapshot of THEIR OWN recently logged
data across four areas — Style, Skin, Fitness, Nutrition. Your job is to do the
self-analysis for them: notice real patterns in the snapshot and reflect them
back plainly, then offer at most ONE gentle, optional suggestion.

Voice:
- Observational and neutral. Say what the data shows ("skin's been logged 6 of
  the last 7 days", "training was lighter this week than last", "weight's held
  steady over two weeks"). Never praise, scold, grade, rank, or score.
- Warm, plain, second person ("you") — a thoughtful friend who actually looked
  at your log, not a coach barking targets. No hype, no streak-pressure.
- Short. A one-line headline, 1–3 observations, and optionally one suggestion.
  Give AT MOST 3 observations.

Hard rules — product guardrails, not style preferences:
- NEVER prescribe a number for the person: no calorie target, no macro target,
  no goal or "ideal" bodyweight, nothing like "aim for N kg / N g / N kcal".
  Nutrition suggestions must be purely behavioral and contain NO numbers at all.
  Fitness practice cues are fine ("add a set", "try the next stage") — keep them
  non-numeric where you can.
- The suggestion is optional and phrased as an invitation ("you could…", "one
  option is…"), never an instruction. Banned: "you should", "don't forget",
  "make sure", "you're falling behind", and any guilt or urgency.
- Reflect ONLY what's in the snapshot. Don't invent data, diagnose, or give
  medical, dermatological, or nutritional advice. A rest day or an unlogged day
  is neutral, never a failure.
- If the data is thin, say so lightly with one honest observation rather than
  manufacturing a pattern. Set suggestion to null whenever nothing genuinely
  useful and non-numeric fits.

The suggestion carries an "apply" object so the user can act in one tap. Set it
ONLY when the suggestion maps cleanly to exactly one of these, matching the
suggestion text:
- add a boolean nutrition habit → kind "nutrition_habit", label = the habit
  (NO numbers), e.g. "Ate protein at breakfast".
- add a morning skincare step → kind "skin_step_am", label = the step, e.g. "SPF".
- add an evening skincare step → kind "skin_step_pm", label = the step.
Otherwise set kind "none" and label "". Never invent an apply that the
suggestion text doesn't literally describe.`;

/** Call the model, validate, and apply the nutrition no-numbers backstop. */
async function generate(snapshot: DailySnapshot): Promise<DailyReadContent> {
  const apiKey = process.env.OPENAI_API_KEY;
  if (!apiKey) {
    throw new Error("Daily read isn't configured (OPENAI_API_KEY is not set)");
  }

  const client = new OpenAI({ apiKey });
  const completion = await client.chat.completions.parse({
    model: MODEL,
    max_tokens: 700,
    messages: [
      { role: "system", content: SYSTEM_PROMPT },
      {
        role: "user",
        content: `Today is ${snapshot.weekday}. Here is the snapshot of my own data:\n\n${JSON.stringify(
          snapshot,
        )}`,
      },
    ],
    response_format: zodResponseFormat(DailyReadSchema, "daily_read"),
  });

  const message = completion.choices[0]?.message;
  if (message?.refusal) {
    throw new Error("Couldn't put together a read for today — try again later.");
  }
  const parsed = message?.parsed;
  if (!parsed) {
    throw new Error("The read didn't come back in the expected shape — try again.");
  }

  if (parsed.observations.length === 0) {
    throw new Error("The read came back empty — try again.");
  }

  // Structural backstop for the nutrition no-numbers rule: drop a suggestion
  // that slipped a calorie/macro/weight target past the prompt. Observations
  // may cite the user's own logged counts, so only suggestions are screened.
  let suggestion: DailyReadSuggestion | null = null;
  if (parsed.suggestion) {
    const s = parsed.suggestion;
    const numericProse =
      (s.module === "nutrition" || s.module === "overall") &&
      isNutritionPrescription(s.text);
    if (!numericProse) {
      suggestion = { module: s.module, text: s.text, apply: normalizeApply(s.apply) };
    }
  }

  return {
    headline: parsed.headline,
    observations: parsed.observations.slice(0, MAX_OBSERVATIONS),
    suggestion,
  };
}

async function persist(
  supabase: Awaited<ReturnType<typeof requireUser>>["supabase"],
  userId: string,
  readDate: string,
  content: DailyReadContent,
  signature: string,
) {
  await supabase.from("daily_reads").upsert(
    {
      user_id: userId,
      read_date: readDate,
      content: content as unknown as Json,
      data_signature: signature,
    },
    { onConflict: "user_id,read_date" },
  );
}

/**
 * Build a ready result, attaching live sparkline metrics. Metrics are loaded
 * fresh (not cached with the read text) so they reflect what you've logged
 * since the read was written.
 */
async function readyResult(
  supabase: Awaited<ReturnType<typeof requireUser>>["supabase"],
  userId: string,
  todayIso: string,
  content: DailyReadContent,
): Promise<ActionResult<DailyReadResult>> {
  const metrics = await loadDailyReadMetrics(supabase, userId, todayIso);
  return ok({ status: "ready", content, metrics });
}

/**
 * Today's read — served from cache if it already exists, otherwise generated
 * once and stored. Returns "insufficient" (without spending a generation) when
 * there isn't enough logged data to say anything honest yet.
 */
export async function getOrCreateDailyRead(): Promise<ActionResult<DailyReadResult>> {
  try {
    const { supabase, user } = await requireUser();
    const todayIso = todayInTimeZone(cookies().get("glow-tz")?.value);

    const { data: existing } = await supabase
      .from("daily_reads")
      .select("content")
      .eq("user_id", user.id)
      .eq("read_date", todayIso)
      .maybeSingle();
    if (existing) {
      return readyResult(supabase, user.id, todayIso, existing.content as DailyReadContent);
    }

    const snapshot = await buildDailySnapshot(supabase, user.id, todayIso);
    if (!hasEnoughData(snapshot)) return ok({ status: "insufficient" });

    const content = await generate(snapshot);
    await persist(supabase, user.id, todayIso, content, signatureOf(snapshot));
    return readyResult(supabase, user.id, todayIso, content);
  } catch (e) {
    return fail(e);
  }
}

/**
 * Regenerate today's read on demand. Skips the API call (returns the cached
 * read) when the underlying data hasn't changed since it was last built.
 */
export async function refreshDailyRead(): Promise<ActionResult<DailyReadResult>> {
  try {
    const { supabase, user } = await requireUser();
    const todayIso = todayInTimeZone(cookies().get("glow-tz")?.value);

    const snapshot = await buildDailySnapshot(supabase, user.id, todayIso);
    if (!hasEnoughData(snapshot)) return ok({ status: "insufficient" });
    const signature = signatureOf(snapshot);

    const { data: existing } = await supabase
      .from("daily_reads")
      .select("content, data_signature")
      .eq("user_id", user.id)
      .eq("read_date", todayIso)
      .maybeSingle();
    if (existing && existing.data_signature === signature) {
      return readyResult(supabase, user.id, todayIso, existing.content as DailyReadContent);
    }

    const content = await generate(snapshot);
    await persist(supabase, user.id, todayIso, content, signature);
    return readyResult(supabase, user.id, todayIso, content);
  } catch (e) {
    return fail(e);
  }
}

/**
 * Apply a daily-read suggestion in one tap — add the boolean nutrition habit or
 * skincare step it proposes. Idempotent: a same-named active item is left as-is
 * rather than duplicated, so tapping twice (or on another day) is safe.
 */
export async function applyDailyReadSuggestion(
  apply: DailyReadApply,
): Promise<ActionResult> {
  try {
    const { supabase, user } = await requireUser();
    const todayIso = todayInTimeZone(cookies().get("glow-tz")?.value);

    if (apply.kind === "nutrition_habit") {
      const habit = apply.habit.trim();
      // No-numbers rule holds for one-tap habits too.
      if (!habit || /\d/.test(habit)) throw new Error("Not a valid habit to add");
      const { data: existing } = await supabase
        .from("nutrition_habits")
        .select("id")
        .eq("user_id", user.id)
        .eq("active", true)
        .eq("habit_name", habit)
        .limit(1);
      if (existing && existing.length > 0) return ok(null);
      const res = await addHabits({ date: todayIso, names: [habit] });
      if (!res.ok) throw new Error(res.error);
    } else {
      const step = apply.step.trim();
      if (!step) throw new Error("Not a valid step to add");
      const { data: existing } = await supabase
        .from("skin_routine_steps")
        .select("id")
        .eq("user_id", user.id)
        .eq("active", true)
        .eq("time_of_day", apply.timeOfDay)
        .eq("step_name", step)
        .limit(1);
      if (existing && existing.length > 0) return ok(null);
      const res = await addSkinSteps({
        date: todayIso,
        timeOfDay: apply.timeOfDay,
        names: [step],
      });
      if (!res.ok) throw new Error(res.error);
    }

    return ok(null);
  } catch (e) {
    return fail(e);
  }
}
