"use server";

import { revalidatePath } from "next/cache";
import OpenAI from "openai";
import { zodResponseFormat } from "openai/helpers/zod";
import { z } from "zod";
import { fail, ok, requireUser, type ActionResult } from "@/lib/server/require-user";
import {
  dayTotals,
  rescaleNutrients,
  MEALS,
  type MealId,
  type Nutrients,
} from "@/lib/nutritionDiary";

const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;

type Supabase = Awaited<ReturnType<typeof requireUser>>["supabase"];

function cleanName(name: string, max = 120): string {
  const n = name.trim();
  if (!n || n.length > max) throw new Error("Invalid name");
  return n;
}

function cleanNumber(
  value: number | null,
  min: number,
  max: number,
  decimals = 1,
): number | null {
  if (value === null) return null;
  if (!Number.isFinite(value) || value < min || value > max) {
    throw new Error("Value out of range");
  }
  const f = 10 ** decimals;
  return Math.round(value * f) / f;
}

function cleanNutrients(n: Nutrients): Nutrients {
  return {
    calories: cleanNumber(n.calories, 0, 20000, 0),
    proteinG: cleanNumber(n.proteinG, 0, 2000),
    carbsG: cleanNumber(n.carbsG, 0, 3000),
    fatG: cleanNumber(n.fatG, 0, 2000),
  };
}

/**
 * Recompute the day's totals from its entries and upsert nutrition_logs —
 * the per-day cache that Insights, the daily read, and the quick log read.
 * Notes on the log row are preserved; a day whose last entry was deleted
 * keeps an all-null row (harmless, and cheaper than delete-or-update logic).
 */
async function syncDayTotals(supabase: Supabase, userId: string, dateIso: string) {
  const { data, error } = await supabase
    .from("nutrition_entries")
    .select("calories, protein_g, carbs_g, fat_g")
    .eq("user_id", userId)
    .eq("log_date", dateIso);
  if (error) throw error;

  const totals = dayTotals(
    (data ?? []).map((r) => ({
      nutrients: {
        calories: r.calories,
        proteinG: r.protein_g,
        carbsG: r.carbs_g,
        fatG: r.fat_g,
      },
    })) as Parameters<typeof dayTotals>[0],
  );

  const { data: existing } = await supabase
    .from("nutrition_logs")
    .select("notes")
    .eq("user_id", userId)
    .eq("log_date", dateIso)
    .maybeSingle();

  const { error: upsertError } = await supabase.from("nutrition_logs").upsert(
    {
      user_id: userId,
      log_date: dateIso,
      calories: totals.calories,
      protein_g: totals.proteinG === null ? null : Math.round(totals.proteinG),
      carbs_g: totals.carbsG === null ? null : Math.round(totals.carbsG),
      fat_g: totals.fatG === null ? null : Math.round(totals.fatG),
      notes: existing?.notes ?? null,
    },
    { onConflict: "user_id,log_date" },
  );
  if (upsertError) throw upsertError;
}

function revalidateDiary() {
  revalidatePath("/nutrition");
  revalidatePath("/insights");
  revalidatePath("/today");
}

export async function addDiaryEntry(input: {
  date: string;
  meal: MealId;
  foodName: string;
  brand: string | null;
  barcode: string | null;
  source: "search" | "barcode" | "custom" | "ai" | "manual";
  quantity: number;
  unit: "g" | "ml" | "serving";
  servingGrams: number | null;
  nutrients: Nutrients;
}): Promise<ActionResult> {
  try {
    if (!ISO_DATE.test(input.date)) throw new Error("Invalid date");
    if (!MEALS.includes(input.meal)) throw new Error("Invalid meal");
    if (!["g", "ml", "serving"].includes(input.unit)) throw new Error("Invalid unit");
    if (!["search", "barcode", "custom", "ai", "manual"].includes(input.source)) {
      throw new Error("Invalid source");
    }
    const quantity = cleanNumber(input.quantity, 0.01, 100000, 2);
    if (quantity === null) throw new Error("Invalid quantity");
    const nutrients = cleanNutrients(input.nutrients);

    const { supabase, user } = await requireUser();
    const { error } = await supabase.from("nutrition_entries").insert({
      user_id: user.id,
      log_date: input.date,
      meal: input.meal,
      food_name: cleanName(input.foodName),
      brand: input.brand?.trim().slice(0, 60) || null,
      barcode: input.barcode && /^\d{6,14}$/.test(input.barcode) ? input.barcode : null,
      source: input.source,
      quantity,
      unit: input.unit,
      serving_grams: cleanNumber(input.servingGrams, 0.1, 5000),
      calories: nutrients.calories,
      protein_g: nutrients.proteinG,
      carbs_g: nutrients.carbsG,
      fat_g: nutrients.fatG,
    });
    if (error) throw error;

    await syncDayTotals(supabase, user.id, input.date);
    revalidateDiary();
    return ok(null);
  } catch (e) {
    return fail(e);
  }
}

/** Change an entry's amount; stored nutrients rescale proportionally. */
export async function updateDiaryEntryQuantity(input: {
  id: string;
  date: string;
  quantity: number;
}): Promise<ActionResult> {
  try {
    if (!ISO_DATE.test(input.date)) throw new Error("Invalid date");
    const quantity = cleanNumber(input.quantity, 0.01, 100000, 2);
    if (quantity === null) throw new Error("Invalid quantity");

    const { supabase, user } = await requireUser();
    const { data: entry, error: readError } = await supabase
      .from("nutrition_entries")
      .select("quantity, calories, protein_g, carbs_g, fat_g")
      .eq("id", input.id)
      .eq("user_id", user.id)
      .single();
    if (readError) throw readError;

    const scaled = rescaleNutrients(
      {
        calories: entry.calories,
        proteinG: entry.protein_g,
        carbsG: entry.carbs_g,
        fatG: entry.fat_g,
      },
      entry.quantity,
      quantity,
    );
    const { error } = await supabase
      .from("nutrition_entries")
      .update({
        quantity,
        calories: scaled.calories,
        protein_g: scaled.proteinG,
        carbs_g: scaled.carbsG,
        fat_g: scaled.fatG,
      })
      .eq("id", input.id)
      .eq("user_id", user.id);
    if (error) throw error;

    await syncDayTotals(supabase, user.id, input.date);
    revalidateDiary();
    return ok(null);
  } catch (e) {
    return fail(e);
  }
}

export async function deleteDiaryEntry(input: {
  id: string;
  date: string;
}): Promise<ActionResult> {
  try {
    if (!ISO_DATE.test(input.date)) throw new Error("Invalid date");
    const { supabase, user } = await requireUser();
    const { error } = await supabase
      .from("nutrition_entries")
      .delete()
      .eq("id", input.id)
      .eq("user_id", user.id);
    if (error) throw error;

    await syncDayTotals(supabase, user.id, input.date);
    revalidateDiary();
    return ok(null);
  } catch (e) {
    return fail(e);
  }
}

export async function addCustomFood(input: {
  name: string;
  brand: string | null;
  caloriesPer100g: number | null;
  proteinPer100g: number | null;
  carbsPer100g: number | null;
  fatPer100g: number | null;
  servingGrams: number | null;
}): Promise<ActionResult> {
  try {
    const { supabase, user } = await requireUser();
    const { error } = await supabase.from("custom_foods").insert({
      user_id: user.id,
      name: cleanName(input.name),
      brand: input.brand?.trim().slice(0, 60) || null,
      calories_100g: cleanNumber(input.caloriesPer100g, 0, 900, 0),
      protein_100g: cleanNumber(input.proteinPer100g, 0, 100),
      carbs_100g: cleanNumber(input.carbsPer100g, 0, 100),
      fat_100g: cleanNumber(input.fatPer100g, 0, 100),
      serving_grams: cleanNumber(input.servingGrams, 0.1, 5000),
    });
    if (error) throw error;
    revalidatePath("/nutrition");
    return ok(null);
  } catch (e) {
    return fail(e);
  }
}

export async function deleteCustomFood(input: { id: string }): Promise<ActionResult> {
  try {
    const { supabase, user } = await requireUser();
    const { error } = await supabase
      .from("custom_foods")
      .delete()
      .eq("id", input.id)
      .eq("user_id", user.id);
    if (error) throw error;
    revalidatePath("/nutrition");
    return ok(null);
  } catch (e) {
    return fail(e);
  }
}

/**
 * USER-ENTERED goals only (data rules): this stores what the user typed into
 * user_settings.settings.nutrition_goals. There is deliberately no code path
 * that computes a target from body data.
 */
export async function setNutritionGoals(input: {
  calories: number | null;
  proteinG: number | null;
  carbsG: number | null;
  fatG: number | null;
}): Promise<ActionResult> {
  try {
    const goals = {
      calories: cleanNumber(input.calories, 1, 20000, 0),
      protein_g: cleanNumber(input.proteinG, 1, 2000, 0),
      carbs_g: cleanNumber(input.carbsG, 1, 3000, 0),
      fat_g: cleanNumber(input.fatG, 1, 2000, 0),
    };
    const { supabase, user } = await requireUser();
    const { data: existing } = await supabase
      .from("user_settings")
      .select("settings")
      .eq("user_id", user.id)
      .maybeSingle();
    const settings =
      typeof existing?.settings === "object" && existing.settings !== null
        ? (existing.settings as Record<string, unknown>)
        : {};
    const { error } = await supabase
      .from("user_settings")
      .upsert({ user_id: user.id, settings: { ...settings, nutrition_goals: goals } });
    if (error) throw error;
    revalidatePath("/nutrition");
    revalidatePath("/settings/nutrition");
    return ok(null);
  } catch (e) {
    return fail(e);
  }
}

// ---------------------------------------------------------------------------
// AI estimate: free text → one food entry draft (review-before-save, as always)
// ---------------------------------------------------------------------------

const EstimateSchema = z.object({
  name: z.string(),
  quantityGrams: z.number().nullable(),
  calories: z.number().nullable(),
  proteinG: z.number().nullable(),
  carbsG: z.number().nullable(),
  fatG: z.number().nullable(),
});

export type FoodEstimate = z.infer<typeof EstimateSchema>;

// Any structured-outputs-capable OpenAI model works; swap here to change it.
const MODEL = "gpt-4o";

const ESTIMATE_PROMPT = `You estimate nutrition for ONE food or dish a person says they ate, for their
own food diary in the Glow app. They review and edit the numbers before
anything is saved — you draft, you don't decide.

Rules:
- Output nutrition FOR THE DESCRIBED PORTION (not per 100 g): a short clean
  name, the portion's estimated weight in grams (null if you truly can't say),
  and calories/protein/carbs/fat for that portion. Honest central estimates,
  no rounding games.
- This is transcription help for what they ALREADY ate. NEVER output advice,
  a target, or a recommended intake. Never comment on the food.
- If the note describes multiple distinct foods, estimate the combined dish
  under one sensible name.
- The note may be German or English; answer the name in the note's language.`;

export async function estimateFoodEntry(input: {
  text: string;
}): Promise<ActionResult<FoodEstimate>> {
  try {
    const text = input.text.trim();
    if (!text || text.length > 300) throw new Error("Describe the food in a short sentence");
    await requireUser();

    const apiKey = process.env.OPENAI_API_KEY;
    if (!apiKey) {
      throw new Error("AI estimates aren't configured (OPENAI_API_KEY is not set)");
    }
    const client = new OpenAI({ apiKey });
    const completion = await client.chat.completions.parse({
      model: MODEL,
      max_tokens: 300,
      messages: [
        { role: "system", content: ESTIMATE_PROMPT },
        { role: "user", content: text },
      ],
      response_format: zodResponseFormat(EstimateSchema, "food_estimate"),
    });

    const message = completion.choices[0]?.message;
    if (message?.refusal || !message?.parsed) {
      throw new Error("Couldn't estimate that — try describing it differently.");
    }
    const parsed = message.parsed;
    // Tolerant clamps: an implausible single field becomes null (editable in
    // the draft) instead of failing the whole estimate.
    const orNull = (v: number | null, min: number, max: number, decimals = 1) => {
      if (v === null || !Number.isFinite(v) || v < min || v > max) return null;
      const f = 10 ** decimals;
      return Math.round(v * f) / f;
    };
    return ok({
      name: parsed.name.trim().slice(0, 120) || "Estimated food",
      quantityGrams: orNull(parsed.quantityGrams, 1, 5000, 0),
      calories: orNull(parsed.calories, 0, 20000, 0),
      proteinG: orNull(parsed.proteinG, 0, 2000),
      carbsG: orNull(parsed.carbsG, 0, 3000),
      fatG: orNull(parsed.fatG, 0, 2000),
    });
  } catch (e) {
    return fail(e);
  }
}
