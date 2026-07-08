"use client";

import { useState, useTransition } from "react";
import { Card } from "@/components/ui/Card";
import { logNutritionNumbers } from "@/modules/nutrition/actions";
import { todayISO } from "@/lib/dates";
import type { NutritionLogEntry } from "@/modules/nutrition/queries";
import { cn } from "@/lib/cn";

function NumberField({
  label,
  unit,
  value,
  onChange,
}: {
  label: string;
  unit: string;
  value: string;
  onChange: (next: string) => void;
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

export function NutritionLogCard({ entry }: { entry: NutritionLogEntry | null }) {
  const [calories, setCalories] = useState(entry?.calories?.toString() ?? "");
  const [protein, setProtein] = useState(entry?.proteinG?.toString() ?? "");
  const [carbs, setCarbs] = useState(entry?.carbsG?.toString() ?? "");
  const [fat, setFat] = useState(entry?.fatG?.toString() ?? "");
  const [notes, setNotes] = useState(entry?.notes ?? "");
  const [busy, startTransition] = useTransition();
  const [saved, setSaved] = useState(false);

  function toNumOrNull(s: string): number | null {
    const trimmed = s.trim();
    return trimmed === "" ? null : Number(trimmed);
  }

  function save() {
    setSaved(false);
    startTransition(async () => {
      const result = await logNutritionNumbers({
        date: todayISO(),
        calories: toNumOrNull(calories),
        proteinG: toNumOrNull(protein),
        carbsG: toNumOrNull(carbs),
        fatG: toNumOrNull(fat),
        notes,
      });
      if (result.ok) {
        setSaved(true);
        setTimeout(() => setSaved(false), 2000);
      }
    });
  }

  return (
    <Card className={cn("p-4", busy && "opacity-70")}>
      <div className="mb-3 flex items-center justify-between">
        <h3 className="text-headline font-semibold">Today’s nutrition</h3>
        <span className="text-caption text-label-3">Optional, whatever you tracked</span>
      </div>
      <div className="grid grid-cols-2 gap-3">
        <NumberField label="Calories" unit="kcal" value={calories} onChange={setCalories} />
        <NumberField label="Protein" unit="g" value={protein} onChange={setProtein} />
        <NumberField label="Carbs" unit="g" value={carbs} onChange={setCarbs} />
        <NumberField label="Fat" unit="g" value={fat} onChange={setFat} />
      </div>
      <input
        value={notes}
        onChange={(e) => setNotes(e.target.value)}
        placeholder="Note (optional)"
        className="mt-3 w-full bg-transparent text-caption text-label placeholder:text-label-3 focus:outline-none"
      />
      <button
        type="button"
        disabled={busy}
        onClick={save}
        className="mt-3 w-full rounded-xl bg-surface-2 py-2.5 text-body font-semibold text-label disabled:opacity-40"
      >
        {busy ? "Saving…" : saved ? "Saved" : "Save"}
      </button>
    </Card>
  );
}
