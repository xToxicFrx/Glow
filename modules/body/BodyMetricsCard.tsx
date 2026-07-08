"use client";

import { useMemo, useState, useTransition } from "react";
import { Card } from "@/components/ui/Card";
import { ChevronDownIcon, ChevronUpIcon } from "@/components/icons";
import { logBodyMetrics, setHeight } from "@/modules/body/actions";
import { todayISO } from "@/lib/dates";
import { bmiCategory, computeBmi } from "@/lib/health";
import type { BodyMetricEntry } from "@/modules/body/queries";
import { cn } from "@/lib/cn";

function toNumOrNull(s: string): number | null {
  const trimmed = s.trim();
  return trimmed === "" ? null : Number(trimmed);
}

export function BodyMetricsCard({
  heightCm,
  today,
}: {
  heightCm: number | null;
  today: BodyMetricEntry | null;
}) {
  const [height, setHeightInput] = useState(heightCm?.toString() ?? "");
  const [weight, setWeight] = useState(today?.weightKg?.toString() ?? "");
  const [waist, setWaist] = useState(today?.waistCm?.toString() ?? "");
  const [chest, setChest] = useState(today?.chestCm?.toString() ?? "");
  const [hip, setHip] = useState(today?.hipCm?.toString() ?? "");
  const [expanded, setExpanded] = useState(false);
  const [busy, startTransition] = useTransition();
  const [saved, setSaved] = useState(false);

  const bmi = useMemo(() => {
    const w = toNumOrNull(weight);
    const h = toNumOrNull(height);
    if (w === null || h === null) return null;
    return computeBmi(w, h);
  }, [weight, height]);

  function save() {
    setSaved(false);
    startTransition(async () => {
      const heightValue = toNumOrNull(height);
      const results = await Promise.all([
        heightValue !== heightCm ? setHeight({ heightCm: heightValue }) : null,
        logBodyMetrics({
          date: todayISO(),
          weightKg: toNumOrNull(weight),
          waistCm: toNumOrNull(waist),
          chestCm: toNumOrNull(chest),
          hipCm: toNumOrNull(hip),
          notes: "",
        }),
      ]);
      if (results.every((r) => r === null || r.ok)) {
        setSaved(true);
        setTimeout(() => setSaved(false), 2000);
      }
    });
  }

  return (
    <Card className={cn("p-4", busy && "opacity-70")}>
      <div className="mb-3 flex items-center justify-between">
        <h3 className="text-headline font-semibold">Body</h3>
        {bmi !== null ? (
          <span className="text-caption text-label-2">
            BMI {bmi.toFixed(1)} · {bmiCategory(bmi)}
          </span>
        ) : null}
      </div>

      <div className="grid grid-cols-2 gap-3">
        <label className="flex flex-col gap-1">
          <span className="text-caption2 font-semibold uppercase tracking-wide text-label-3">
            Weight
          </span>
          <span className="flex items-baseline gap-1 rounded-lg bg-surface-2 px-3 py-2">
            <input
              value={weight}
              onChange={(e) => setWeight(e.target.value.replace(/[^\d.]/g, ""))}
              inputMode="decimal"
              placeholder="—"
              className="w-full min-w-0 bg-transparent text-body tabular-nums text-label placeholder:text-label-3 focus:outline-none"
            />
            <span className="shrink-0 text-caption text-label-3">kg</span>
          </span>
        </label>
        <label className="flex flex-col gap-1">
          <span className="text-caption2 font-semibold uppercase tracking-wide text-label-3">
            Height
          </span>
          <span className="flex items-baseline gap-1 rounded-lg bg-surface-2 px-3 py-2">
            <input
              value={height}
              onChange={(e) => setHeightInput(e.target.value.replace(/[^\d.]/g, ""))}
              inputMode="decimal"
              placeholder="—"
              className="w-full min-w-0 bg-transparent text-body tabular-nums text-label placeholder:text-label-3 focus:outline-none"
            />
            <span className="shrink-0 text-caption text-label-3">cm</span>
          </span>
        </label>
      </div>

      <button
        type="button"
        onClick={() => setExpanded((v) => !v)}
        className="mt-3 flex items-center gap-1 text-caption font-medium text-blue"
      >
        Measurements
        {expanded ? <ChevronUpIcon size={14} /> : <ChevronDownIcon size={14} />}
      </button>

      {expanded ? (
        <div className="mt-3 grid grid-cols-3 gap-3">
          <label className="flex flex-col gap-1">
            <span className="text-caption2 font-semibold uppercase tracking-wide text-label-3">
              Waist
            </span>
            <span className="flex items-baseline gap-1 rounded-lg bg-surface-2 px-2.5 py-2">
              <input
                value={waist}
                onChange={(e) => setWaist(e.target.value.replace(/[^\d.]/g, ""))}
                inputMode="decimal"
                placeholder="—"
                className="w-full min-w-0 bg-transparent text-caption tabular-nums text-label placeholder:text-label-3 focus:outline-none"
              />
              <span className="shrink-0 text-caption2 text-label-3">cm</span>
            </span>
          </label>
          <label className="flex flex-col gap-1">
            <span className="text-caption2 font-semibold uppercase tracking-wide text-label-3">
              Chest
            </span>
            <span className="flex items-baseline gap-1 rounded-lg bg-surface-2 px-2.5 py-2">
              <input
                value={chest}
                onChange={(e) => setChest(e.target.value.replace(/[^\d.]/g, ""))}
                inputMode="decimal"
                placeholder="—"
                className="w-full min-w-0 bg-transparent text-caption tabular-nums text-label placeholder:text-label-3 focus:outline-none"
              />
              <span className="shrink-0 text-caption2 text-label-3">cm</span>
            </span>
          </label>
          <label className="flex flex-col gap-1">
            <span className="text-caption2 font-semibold uppercase tracking-wide text-label-3">
              Hip
            </span>
            <span className="flex items-baseline gap-1 rounded-lg bg-surface-2 px-2.5 py-2">
              <input
                value={hip}
                onChange={(e) => setHip(e.target.value.replace(/[^\d.]/g, ""))}
                inputMode="decimal"
                placeholder="—"
                className="w-full min-w-0 bg-transparent text-caption tabular-nums text-label placeholder:text-label-3 focus:outline-none"
              />
              <span className="shrink-0 text-caption2 text-label-3">cm</span>
            </span>
          </label>
        </div>
      ) : null}

      <button
        type="button"
        disabled={busy}
        onClick={save}
        className="mt-4 w-full rounded-xl bg-surface-2 py-2.5 text-body font-semibold text-label disabled:opacity-40"
      >
        {busy ? "Saving…" : saved ? "Saved" : "Save"}
      </button>
    </Card>
  );
}
