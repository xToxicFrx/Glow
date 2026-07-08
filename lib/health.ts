// Derived health math — nothing here is stored (docs/PROPOSAL.md v1.1
// amendment): BMI is computed on the fly from weight_kg + user_settings
// .height_cm so it never goes stale when either input is edited alone.

export function computeBmi(weightKg: number, heightCm: number): number | null {
  if (weightKg <= 0 || heightCm <= 0) return null;
  const heightM = heightCm / 100;
  return weightKg / (heightM * heightM);
}

/**
 * Neutral, informational-only category labels — no color coding, no
 * "healthy/unhealthy" judgment language. The app's no-dark-patterns rule
 * (spec §11) applies to every number, not just streaks.
 */
export function bmiCategory(bmi: number): string {
  if (bmi < 18.5) return "Below typical range";
  if (bmi < 25) return "Typical range";
  if (bmi < 30) return "Above typical range";
  return "Well above typical range";
}

export function kgToLb(kg: number): number {
  return kg * 2.20462262;
}

export function lbToKg(lb: number): number {
  return lb / 2.20462262;
}

export function cmToIn(cm: number): number {
  return cm / 2.54;
}

export function inToCm(inches: number): number {
  return inches * 2.54;
}
