"use server";

import OpenAI from "openai";
import { zodResponseFormat } from "openai/helpers/zod";
import { z } from "zod";
import { fail, ok, type ActionResult } from "@/lib/server/require-user";

export type PlanArea = "fitness" | "skin" | "nutrition";

// Any structured-outputs-capable OpenAI model works; swap here to change it.
const MODEL = "gpt-4o";

// OpenAI strict structured outputs reject array minItems/maxItems, so the
// length bounds below are enforced in code after parsing, not in the schema.
const FitnessPlanSchema = z.object({
  skillName: z.string(),
  stages: z.array(z.string()),
});
const SkinPlanSchema = z.object({
  amSteps: z.array(z.string()),
  pmSteps: z.array(z.string()),
});
const NutritionPlanSchema = z.object({
  habits: z.array(z.string()),
});

export type FitnessPlanDraft = z.infer<typeof FitnessPlanSchema>;
export type SkinPlanDraft = z.infer<typeof SkinPlanSchema>;
export type NutritionPlanDraft = z.infer<typeof NutritionPlanSchema>;
export type PlanDraft = FitnessPlanDraft | SkinPlanDraft | NutritionPlanDraft;

const SYSTEM_PROMPT = `You draft structure — not medical, dermatological, or nutritional advice — for a
personal habit-tracking app called Glow. The user describes a goal in their
own words; you propose a reasonable, generic starting structure they will
review and edit themselves before anything is saved.

Rules:
- Fitness: break a skill into an ordered progression of 2–10 concrete, learnable
  stages (easiest first). Use short stage names (e.g. "Tuck hold", "Negatives"),
  not paragraphs.
- Skin: propose an ordered AM and/or PM routine as short step names (e.g.
  "Cleanser", "Vitamin C", "SPF"), standard dermatology-adjacent ordering
  (cleanse before treat before moisturize before sun protection). Up to 8 steps
  each. Never suggest a specific brand or medical-grade product.
- Nutrition: propose 1–8 short, checkable YES/NO habit statements (e.g. "Ate
  protein at each meal"). NEVER include a number, a calorie, weight, macro
  target, or portion size — Glow's nutrition tracking is boolean habits only,
  by hard product rule. A habit like "Ate under 2000 calories" is invalid;
  rewrite it as a non-numeric equivalent or omit it.
- If the goal implies something requiring real medical, dermatological, or
  injury-specific guidance (a skin condition, an existing injury, a health
  condition), keep the structure generic and skip anything that requires
  professional judgment you don't have.
- Stay generic and skimmable. The user edits before saving — draft a
  reasonable starting point, not a finished prescription.`;

function schemaFor(area: PlanArea) {
  if (area === "fitness") return FitnessPlanSchema;
  if (area === "skin") return SkinPlanSchema;
  return NutritionPlanSchema;
}

export async function generatePlanDraft(input: {
  area: PlanArea;
  goal: string;
}): Promise<ActionResult<PlanDraft>> {
  try {
    const goal = input.goal.trim();
    if (!goal || goal.length > 500) throw new Error("Describe your goal in a sentence or two");

    const apiKey = process.env.OPENAI_API_KEY;
    if (!apiKey) {
      throw new Error("AI plan generation isn't configured (OPENAI_API_KEY is not set)");
    }

    const client = new OpenAI({ apiKey });
    const schema = schemaFor(input.area);

    const completion = await client.chat.completions.parse({
      model: MODEL,
      max_tokens: 1024,
      messages: [
        { role: "system", content: SYSTEM_PROMPT },
        { role: "user", content: `Area: ${input.area}\nGoal: ${goal}` },
      ],
      response_format: zodResponseFormat(schema, "plan_draft"),
    });

    const message = completion.choices[0]?.message;
    if (message?.refusal) {
      throw new Error("Couldn't draft a plan for that — try rephrasing your goal.");
    }
    const parsed = message?.parsed;
    if (!parsed) {
      throw new Error("The draft didn't come back in the expected shape — try again.");
    }

    if (input.area === "fitness") {
      const draft = parsed as FitnessPlanDraft;
      draft.stages = draft.stages.slice(0, 10);
      if (draft.stages.length < 2) {
        throw new Error("Couldn't draft a staged progression for that — try rephrasing.");
      }
    } else if (input.area === "skin") {
      const draft = parsed as SkinPlanDraft;
      draft.amSteps = draft.amSteps.slice(0, 8);
      draft.pmSteps = draft.pmSteps.slice(0, 8);
    } else {
      // Enforce the nutrition no-numbers rule structurally, not just via prompt.
      const draft = parsed as NutritionPlanDraft;
      draft.habits = draft.habits.filter((h) => !/\d/.test(h)).slice(0, 8);
      if (draft.habits.length === 0) {
        throw new Error("Couldn't draft numeric-free habits for that goal — try rephrasing.");
      }
    }

    return ok(parsed);
  } catch (e) {
    return fail(e);
  }
}
