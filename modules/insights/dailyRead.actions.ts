"use server";

import Anthropic from "@anthropic-ai/sdk";
import { zodOutputFormat } from "@anthropic-ai/sdk/helpers/zod";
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
  signatureOf,
  isNutritionPrescription,
  type DailyReadContent,
} from "@/lib/dailyRead";

export type DailyReadResult =
  | { status: "ready"; content: DailyReadContent }
  | { status: "insufficient" };

const ModuleEnum = z.enum(["style", "skin", "fitness", "nutrition", "overall"]);
const DailyReadSchema = z.object({
  headline: z.string(),
  observations: z
    .array(z.object({ module: ModuleEnum, text: z.string() }))
    .min(1)
    .max(3),
  suggestion: z.object({ module: ModuleEnum, text: z.string() }).nullable(),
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
  useful and non-numeric fits.`;

/** Call the model, validate, and apply the nutrition no-numbers backstop. */
async function generate(snapshot: DailySnapshot): Promise<DailyReadContent> {
  const apiKey = process.env.ANTHROPIC_API_KEY;
  if (!apiKey) {
    throw new Error("Daily read isn't configured (ANTHROPIC_API_KEY is not set)");
  }

  const client = new Anthropic({ apiKey });
  const response = await client.messages.parse({
    model: "claude-opus-4-8",
    max_tokens: 1024,
    thinking: { type: "adaptive" },
    output_config: { format: zodOutputFormat(DailyReadSchema), effort: "low" },
    system: SYSTEM_PROMPT,
    messages: [
      {
        role: "user",
        content: `Today is ${snapshot.weekday}. Here is the snapshot of my own data:\n\n${JSON.stringify(
          snapshot,
        )}`,
      },
    ],
  });

  if (response.stop_reason === "refusal") {
    throw new Error("Couldn't put together a read for today — try again later.");
  }
  if (!response.parsed_output) {
    throw new Error("The read didn't come back in the expected shape — try again.");
  }

  const content = response.parsed_output as DailyReadContent;

  // Structural backstop for the nutrition no-numbers rule: drop a suggestion
  // that slipped a calorie/macro/weight target past the prompt. Observations
  // may cite the user's own logged counts, so only suggestions are screened.
  if (
    content.suggestion &&
    (content.suggestion.module === "nutrition" ||
      content.suggestion.module === "overall") &&
    isNutritionPrescription(content.suggestion.text)
  ) {
    content.suggestion = null;
  }

  return content;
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
      return ok({ status: "ready", content: existing.content as DailyReadContent });
    }

    const snapshot = await buildDailySnapshot(supabase, user.id, todayIso);
    if (!hasEnoughData(snapshot)) return ok({ status: "insufficient" });

    const content = await generate(snapshot);
    await persist(supabase, user.id, todayIso, content, signatureOf(snapshot));
    return ok({ status: "ready", content });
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
      return ok({ status: "ready", content: existing.content as DailyReadContent });
    }

    const content = await generate(snapshot);
    await persist(supabase, user.id, todayIso, content, signature);
    return ok({ status: "ready", content });
  } catch (e) {
    return fail(e);
  }
}
