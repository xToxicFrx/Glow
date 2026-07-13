"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import Link from "next/link";
import { AnimatePresence, motion } from "framer-motion";
import { Card } from "@/components/ui/Card";
import { ChevronLeftIcon, ChevronRightIcon, PlusIcon } from "@/components/icons";
import { AddFoodSheet } from "@/modules/nutrition/AddFoodSheet";
import {
  deleteDiaryEntry,
  updateDiaryEntryQuantity,
} from "@/modules/nutrition/diary.actions";
import type { DiaryData } from "@/modules/nutrition/diary.queries";
import {
  dayTotals,
  goalFraction,
  MEAL_LABEL,
  MEALS,
  mealEntries,
  quantityLabel,
  sumNutrients,
  type DiaryEntry,
  type MealId,
} from "@/lib/nutritionDiary";
import { addDays, relativeDayLabel, todayISO } from "@/lib/dates";
import { springSnappy, springStandard } from "@/lib/motion";
import { tapHaptic } from "@/lib/haptics";
import { cn } from "@/lib/cn";

const NUTRITION = "var(--module-nutrition)";

function CalorieRing({ value, goal }: { value: number | null; goal: number | null }) {
  const fraction = goalFraction(value, goal);
  const r = 40;
  const c = 2 * Math.PI * r;
  return (
    <div className="relative size-[104px] shrink-0">
      <svg viewBox="0 0 104 104" className="size-full -rotate-90">
        <circle cx="52" cy="52" r={r} fill="none" stroke="var(--surface-2)" strokeWidth="8" />
        {fraction !== null ? (
          <motion.circle
            cx="52"
            cy="52"
            r={r}
            fill="none"
            stroke={NUTRITION}
            strokeWidth="8"
            strokeLinecap="round"
            strokeDasharray={c}
            initial={{ strokeDashoffset: c }}
            animate={{ strokeDashoffset: c * (1 - fraction) }}
            transition={springStandard}
          />
        ) : null}
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center">
        <span className="text-title3 font-semibold tabular-nums leading-none">
          {value ?? "—"}
        </span>
        <span className="mt-1 text-caption2 text-label-2">
          {goal !== null ? `of ${goal} kcal` : "kcal"}
        </span>
      </div>
    </div>
  );
}

function MacroRow({
  label,
  value,
  goal,
}: {
  label: string;
  value: number | null;
  goal: number | null;
}) {
  const fraction = goalFraction(value, goal);
  return (
    <div>
      <div className="flex items-baseline justify-between">
        <span className="text-caption text-label-2">{label}</span>
        <span className="text-caption tabular-nums text-label">
          {value === null ? "—" : `${Math.round(value)} g`}
          {goal !== null ? (
            <span className="text-label-3"> / {goal} g</span>
          ) : null}
        </span>
      </div>
      <div className="mt-1 h-1 overflow-hidden rounded-full bg-surface-2">
        {fraction !== null ? (
          <motion.div
            className="h-full rounded-full"
            style={{ backgroundColor: NUTRITION, opacity: 0.75 }}
            initial={{ width: 0 }}
            animate={{ width: `${fraction * 100}%` }}
            transition={springStandard}
          />
        ) : null}
      </div>
    </div>
  );
}

function EntryRow({ entry, date }: { entry: DiaryEntry; date: string }) {
  const router = useRouter();
  const [expanded, setExpanded] = useState(false);
  const [qty, setQty] = useState(String(entry.quantity));
  const [busy, startTransition] = useTransition();

  function saveQty() {
    const quantity = Number(qty.replace(",", "."));
    if (!Number.isFinite(quantity) || quantity <= 0 || quantity === entry.quantity) {
      setExpanded(false);
      setQty(String(entry.quantity));
      return;
    }
    startTransition(async () => {
      const res = await updateDiaryEntryQuantity({ id: entry.id, date, quantity });
      if (res.ok) {
        router.refresh();
        setExpanded(false);
      }
    });
  }

  function remove() {
    startTransition(async () => {
      const res = await deleteDiaryEntry({ id: entry.id, date });
      if (res.ok) router.refresh();
    });
  }

  return (
    <div className={cn(busy && "opacity-50")}>
      <button
        type="button"
        onClick={() => {
          tapHaptic();
          setExpanded((v) => !v);
        }}
        className="flex w-full items-center gap-3 px-4 py-3 text-left"
      >
        <span className="min-w-0 flex-1">
          <span className="block truncate text-body">{entry.foodName}</span>
          <span className="mt-0.5 block truncate text-caption text-label-2">
            {[entry.brand, quantityLabel(entry)].filter(Boolean).join(" · ")}
          </span>
        </span>
        <span className="shrink-0 text-body tabular-nums text-label-2">
          {entry.nutrients.calories !== null ? `${entry.nutrients.calories} kcal` : "—"}
        </span>
      </button>
      <AnimatePresence initial={false}>
        {expanded ? (
          <motion.div
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: "auto", opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={springSnappy}
            className="overflow-hidden"
          >
            <div className="flex items-center gap-2 px-4 pb-3">
              <input
                value={qty}
                onChange={(e) => setQty(e.target.value.replace(/[^\d.,]/g, ""))}
                inputMode="decimal"
                className="w-20 rounded-lg bg-surface-2 px-2.5 py-1.5 text-center text-caption tabular-nums text-label focus:outline-none"
              />
              <span className="text-caption text-label-3">
                {entry.unit === "serving" ? "servings" : entry.unit}
              </span>
              <button
                type="button"
                onClick={saveQty}
                className="rounded-lg bg-surface-2 px-3 py-1.5 text-caption font-medium text-label"
              >
                Save
              </button>
              <span className="flex-1" />
              <button
                type="button"
                onClick={remove}
                className="rounded-lg px-3 py-1.5 text-caption font-medium text-red"
              >
                Remove
              </button>
            </div>
          </motion.div>
        ) : null}
      </AnimatePresence>
    </div>
  );
}

export function DiaryView({ date, data }: { date: string; data: DiaryData }) {
  const router = useRouter();
  const [addMeal, setAddMeal] = useState<MealId | null>(null);
  const today = todayISO();

  const totals = dayTotals(data.entries);

  if (!data.ready) {
    return (
      <Card className="p-5">
        <h3 className="text-headline font-semibold">One-time setup needed</h3>
        <p className="mt-2 text-caption leading-relaxed text-label-2">
          The food diary tables aren&apos;t in your database yet. Run the migration
          in <span className="text-label">supabase/migrations/20260711140000_nutrition_diary.sql</span> —
          paste it into the Supabase SQL editor — and this screen turns into your
          meal diary.
        </p>
      </Card>
    );
  }

  return (
    <>
      <div className="flex items-center justify-between">
        <button
          type="button"
          aria-label="Previous day"
          onClick={() => router.push(`/nutrition?date=${addDays(date, -1)}`)}
          className="flex size-9 items-center justify-center rounded-full bg-surface text-label-2"
        >
          <ChevronLeftIcon size={18} />
        </button>
        <span className="text-body font-medium">{relativeDayLabel(date)}</span>
        <button
          type="button"
          aria-label="Next day"
          disabled={date >= today}
          onClick={() => router.push(`/nutrition?date=${addDays(date, 1)}`)}
          className="flex size-9 items-center justify-center rounded-full bg-surface text-label-2 disabled:opacity-30"
        >
          <ChevronRightIcon size={18} />
        </button>
      </div>

      <Card className="mt-3 p-4">
        <div className="flex items-center gap-5">
          <CalorieRing value={totals.calories} goal={data.goals.calories} />
          <div className="min-w-0 flex-1 space-y-3">
            <MacroRow label="Protein" value={totals.proteinG} goal={data.goals.proteinG} />
            <MacroRow label="Carbs" value={totals.carbsG} goal={data.goals.carbsG} />
            <MacroRow label="Fat" value={totals.fatG} goal={data.goals.fatG} />
          </div>
        </div>
        <p className="mt-3 text-caption text-label-3">
          {data.goals.calories !== null || data.goals.proteinG !== null
            ? "Goals are yours — set and changed only by you."
            : (
              <>
                No goals set.{" "}
                <Link href="/settings/nutrition" className="text-blue">
                  Add your own
                </Link>{" "}
                if you want the ring to fill.
              </>
            )}
        </p>
      </Card>

      {MEALS.map((meal) => {
        const entries = mealEntries(data.entries, meal);
        const mealSum = sumNutrients(entries.map((e) => e.nutrients));
        return (
          <section key={meal} className="mt-5">
            <div className="mb-2 flex items-center justify-between px-1">
              <div className="flex items-baseline gap-2">
                <h3 className="text-caption2 font-semibold uppercase tracking-[0.08em] text-label-2">
                  {MEAL_LABEL[meal]}
                </h3>
                {mealSum.calories !== null ? (
                  <span className="text-caption tabular-nums text-label-3">
                    {mealSum.calories} kcal
                  </span>
                ) : null}
              </div>
              <motion.button
                type="button"
                aria-label={`Add food to ${MEAL_LABEL[meal]}`}
                whileTap={{ scale: 0.85 }}
                transition={springSnappy}
                onClick={() => {
                  tapHaptic();
                  setAddMeal(meal);
                }}
                className="flex size-7 items-center justify-center rounded-full bg-surface-2"
                style={{ color: NUTRITION }}
              >
                <PlusIcon size={15} />
              </motion.button>
            </div>
            <Card className="divide-y">
              {entries.length === 0 ? (
                <p className="px-4 py-3.5 text-caption text-label-3">Nothing logged</p>
              ) : (
                entries.map((entry) => <EntryRow key={entry.id} entry={entry} date={date} />)
              )}
            </Card>
          </section>
        );
      })}

      <AddFoodSheet
        meal={addMeal}
        date={date}
        recents={data.recents}
        customFoods={data.customFoods}
        onClose={() => setAddMeal(null)}
      />
    </>
  );
}
