// Shared types + pure guardrail helpers for the daily read (the AI
// self-analysis surfaced on Today). Kept free of Supabase/OpenAI imports so
// it can be unit-tested and imported from both server and client.

import type { ModuleId } from "@/lib/types/domain";

/** "overall" lets a read speak to the whole day, not just one module. */
export type DailyReadModule = ModuleId | "overall";

export type DailyReadObservation = {
  module: DailyReadModule;
  text: string;
};

/**
 * A suggestion the user can act on in one tap. Deliberately a tiny, safe set:
 * add a boolean nutrition habit, or add a skin routine step. Anything else the
 * read can still suggest in prose — it just won't carry a button.
 */
export type DailyReadApply =
  | { kind: "nutrition_habit"; habit: string }
  | { kind: "skin_step"; timeOfDay: "AM" | "PM"; step: string };

export type DailyReadSuggestion = {
  module: DailyReadModule;
  text: string;
  /** Present when the suggestion maps to a concrete one-tap action. */
  apply: DailyReadApply | null;
};

export type DailyReadContent = {
  /** One calm line summarizing the day/week. */
  headline: string;
  /** 1–3 neutral, data-grounded observations. */
  observations: DailyReadObservation[];
  /** At most one optional, non-prescriptive nudge — or null. */
  suggestion: DailyReadSuggestion | null;
};

/** The model's flat apply shape (enum discriminator + a label to add). */
export type RawApply = {
  kind: "none" | "nutrition_habit" | "skin_step_am" | "skin_step_pm";
  label: string;
};

/**
 * Normalize the model's flat apply into a safe, typed action — or null when
 * there's nothing to apply. A nutrition habit carrying any digit is rejected
 * (the no-numbers rule holds for one-tap habits too), leaving the prose
 * suggestion intact but button-less.
 */
export function normalizeApply(raw: RawApply): DailyReadApply | null {
  const label = raw.label.trim();
  if (!label || label.length > 80) return null;
  switch (raw.kind) {
    case "nutrition_habit":
      return /\d/.test(label) ? null : { kind: "nutrition_habit", habit: label };
    case "skin_step_am":
      return { kind: "skin_step", timeOfDay: "AM", step: label };
    case "skin_step_pm":
      return { kind: "skin_step", timeOfDay: "PM", step: label };
    default:
      return null;
  }
}

/**
 * Cheap, dependency-free hash (FNV-1a, 32-bit) of the snapshot a read was
 * built from. Not cryptographic — just enough to answer "did the inputs
 * change since we last generated?" so a refresh can skip a wasted API call.
 */
export function signatureOf(snapshot: unknown): string {
  const json = JSON.stringify(snapshot) ?? "";
  let h = 0x811c9dc5;
  for (let i = 0; i < json.length; i++) {
    h ^= json.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return (h >>> 0).toString(16);
}

// A suggestion may nudge a behavior ("add a protein source at breakfast") but
// must never hand the user a NUMBER to hit in the nutrition/body domain — a
// calorie/macro target or a goal bodyweight is exactly what the no-dark-
// patterns rule (and §7.4's rejection of prescribed numbers) still forbids the
// numeric layer from doing. Fitness practice cues (reps/sets/weight) are opt-in
// and allowed, so the caller only screens nutrition/overall suggestions.
const NUTRITION_NUMBER = /\d[\d.,]*\s?(k?cal|calories?|kj|g\b|gram|%)/i;
const WEIGHT_GOAL =
  /(lose|losing|gain|gaining|drop|shed|reach|target|aim|ideal|down to|get to)\b[^.]{0,24}\d[\d.,]*\s?(kg|kilo|lb|lbs|pound|stone)/i;

/**
 * True if a forward-looking suggestion prescribes a nutrition/body number.
 * Applied only to nutrition + overall suggestions (fitness numbers are fine).
 */
export function isNutritionPrescription(text: string): boolean {
  return NUTRITION_NUMBER.test(text) || WEIGHT_GOAL.test(text);
}
