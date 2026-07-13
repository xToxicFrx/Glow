"use client";

import { useState, useTransition } from "react";
import { setNutritionGoals } from "@/modules/nutrition/diary.actions";
import type { NutritionGoals } from "@/lib/nutritionDiary";

// USER-ENTERED goals only (data rules): this form is the single place goals
// come from — Glow never computes a target for you.

function GoalField({
  label,
  unit,
  value,
  onChange,
}: {
  label: string;
  unit: string;
  value: string;
  onChange: (v: string) => void;
}) {
  return (
    <label className="flex flex-col gap-1">
      <span className="text-caption2 font-semibold uppercase tracking-wide text-label-3">
        {label}
      </span>
      <span className="flex items-baseline gap-1 rounded-lg bg-surface-2 px-3 py-2">
        <input
          value={value}
          onChange={(e) => onChange(e.target.value.replace(/[^\d]/g, ""))}
          inputMode="numeric"
          placeholder="—"
          className="w-full min-w-0 bg-transparent text-body tabular-nums text-label placeholder:text-label-3 focus:outline-none"
        />
        <span className="shrink-0 text-caption text-label-3">{unit}</span>
      </span>
    </label>
  );
}

export function GoalsEditor({ goals }: { goals: NutritionGoals }) {
  const [calories, setCalories] = useState(goals.calories?.toString() ?? "");
  const [protein, setProtein] = useState(goals.proteinG?.toString() ?? "");
  const [carbs, setCarbs] = useState(goals.carbsG?.toString() ?? "");
  const [fat, setFat] = useState(goals.fatG?.toString() ?? "");
  const [busy, startTransition] = useTransition();
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState<string | null>(null);

  function toNum(s: string): number | null {
    return s.trim() === "" ? null : Number(s.trim());
  }

  function save() {
    setSaved(false);
    setError(null);
    startTransition(async () => {
      const res = await setNutritionGoals({
        calories: toNum(calories),
        proteinG: toNum(protein),
        carbsG: toNum(carbs),
        fatG: toNum(fat),
      });
      if (!res.ok) {
        setError(res.error);
        return;
      }
      setSaved(true);
      setTimeout(() => setSaved(false), 2000);
    });
  }

  return (
    <div className="p-4">
      <div className="grid grid-cols-2 gap-3">
        <GoalField label="Calories" unit="kcal" value={calories} onChange={setCalories} />
        <GoalField label="Protein" unit="g" value={protein} onChange={setProtein} />
        <GoalField label="Carbs" unit="g" value={carbs} onChange={setCarbs} />
        <GoalField label="Fat" unit="g" value={fat} onChange={setFat} />
      </div>
      {error ? <p className="mt-3 text-caption text-red">{error}</p> : null}
      <button
        type="button"
        disabled={busy}
        onClick={save}
        className="mt-3 w-full rounded-xl bg-surface-2 py-2.5 text-body font-semibold text-label disabled:opacity-40"
      >
        {busy ? "Saving…" : saved ? "Saved" : "Save goals"}
      </button>
      <p className="mt-3 text-caption text-label-3">
        Your own numbers, entirely optional — leave any field empty and the ring
        simply shows what you logged. Glow never calculates a target for you.
      </p>
    </div>
  );
}
