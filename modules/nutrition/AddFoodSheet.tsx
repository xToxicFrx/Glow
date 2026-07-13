"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, useTransition } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { Segmented } from "@/components/ui/Segmented";
import { BarcodeScan } from "@/modules/nutrition/BarcodeScan";
import {
  addCustomFood,
  addDiaryEntry,
  estimateFoodEntry,
  type FoodEstimate,
} from "@/modules/nutrition/diary.actions";
import type { RecentFood } from "@/modules/nutrition/diary.queries";
import {
  MEAL_LABEL,
  rescaleNutrients,
  scaleNutrients,
  type EntryUnit,
  type FoodHit,
  type MealId,
} from "@/lib/nutritionDiary";
import { springGentle, springSnappy } from "@/lib/motion";
import { successHaptic, tapHaptic } from "@/lib/haptics";
import { ChevronLeftIcon, PlusIcon, SparkleIcon, XIcon } from "@/components/icons";
import { cn } from "@/lib/cn";

// The add-food flow of the diary: search Open Food Facts, scan a barcode,
// re-log a recent food, pick or create a custom food, or let AI draft an
// estimate from free text. Everything funnels into one detail step where the
// amount is confirmed — nothing is saved before that.

type Tab = "search" | "recent" | "mine" | "ai";

type Selection = {
  hit: FoodHit;
  /** Prefill from a recent entry (re-log with the same amount). */
  recent?: RecentFood;
};

function toNum(s: string): number | null {
  const n = Number(s.trim().replace(",", "."));
  return s.trim() === "" || !Number.isFinite(n) ? null : n;
}

function HitRow({
  title,
  detail,
  trailing,
  onTap,
}: {
  title: string;
  detail?: string;
  trailing?: string;
  onTap: () => void;
}) {
  return (
    <button
      type="button"
      onClick={() => {
        tapHaptic();
        onTap();
      }}
      className="flex w-full items-center gap-3 px-4 py-3 text-left"
    >
      <span className="min-w-0 flex-1">
        <span className="block truncate text-body">{title}</span>
        {detail ? (
          <span className="mt-0.5 block truncate text-caption text-label-2">{detail}</span>
        ) : null}
      </span>
      {trailing ? (
        <span className="shrink-0 text-caption tabular-nums text-label-2">{trailing}</span>
      ) : null}
    </button>
  );
}

function Field({
  label,
  value,
  onChange,
  unit,
  decimal,
  width = "",
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  unit?: string;
  decimal?: boolean;
  width?: string;
}) {
  return (
    <label className={cn("flex flex-col gap-1", width)}>
      <span className="text-caption2 font-semibold uppercase tracking-wide text-label-3">
        {label}
      </span>
      <span className="flex items-baseline gap-1 rounded-lg bg-surface-2 px-3 py-2">
        <input
          value={value}
          onChange={(e) =>
            onChange(e.target.value.replace(decimal ? /[^\d.,]/g : /[^\d]/g, ""))
          }
          inputMode={decimal ? "decimal" : "numeric"}
          placeholder="—"
          className="w-full min-w-0 bg-transparent text-body tabular-nums text-label placeholder:text-label-3 focus:outline-none"
        />
        {unit ? <span className="shrink-0 text-caption text-label-3">{unit}</span> : null}
      </span>
    </label>
  );
}

export function AddFoodSheet({
  meal,
  date,
  recents,
  customFoods,
  onClose,
}: {
  meal: MealId | null;
  date: string;
  recents: RecentFood[];
  customFoods: FoodHit[];
  onClose: () => void;
}) {
  const router = useRouter();
  const open = meal !== null;

  const [tab, setTab] = useState<Tab>("search");
  const [query, setQuery] = useState("");
  const [hits, setHits] = useState<FoodHit[]>([]);
  const [searching, setSearching] = useState(false);
  const [scanOpen, setScanOpen] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [selection, setSelection] = useState<Selection | null>(null);
  const [qty, setQty] = useState("100");
  const [unit, setUnit] = useState<EntryUnit>("g");
  const [busy, startTransition] = useTransition();
  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // AI tab
  const [aiText, setAiText] = useState("");
  const [aiBusy, setAiBusy] = useState(false);
  const [estimate, setEstimate] = useState<FoodEstimate | null>(null);

  // "Mine" tab create form
  const [newName, setNewName] = useState("");
  const [newBrand, setNewBrand] = useState("");
  const [newKcal, setNewKcal] = useState("");
  const [newProtein, setNewProtein] = useState("");
  const [newCarbs, setNewCarbs] = useState("");
  const [newFat, setNewFat] = useState("");
  const [newServing, setNewServing] = useState("");
  const [creating, setCreating] = useState(false);

  useEffect(() => {
    if (!open) return;
    setTab("search");
    setQuery("");
    setHits([]);
    setScanOpen(false);
    setError(null);
    setSelection(null);
    setEstimate(null);
    setAiText("");
    setCreating(false);
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = prev;
    };
  }, [open]);

  function runSearch(q: string) {
    setQuery(q);
    setError(null);
    if (debounceRef.current) clearTimeout(debounceRef.current);
    if (q.trim().length < 2) {
      setHits([]);
      setSearching(false);
      return;
    }
    setSearching(true);
    debounceRef.current = setTimeout(async () => {
      try {
        const res = await fetch(
          `/api/nutrition/food-search?q=${encodeURIComponent(q.trim())}`,
        );
        const json = (await res.json()) as { hits?: FoodHit[]; error?: string };
        if (!res.ok) throw new Error(json.error);
        setHits(json.hits ?? []);
      } catch (e) {
        setError(e instanceof Error && e.message ? e.message : "Search failed — try again.");
      }
      setSearching(false);
    }, 400);
  }

  async function lookupBarcode(code: string) {
    setScanOpen(false);
    setError(null);
    setSearching(true);
    try {
      const res = await fetch(`/api/nutrition/food-barcode?code=${code}`);
      const json = (await res.json()) as { hit?: FoodHit; error?: string };
      if (!res.ok || !json.hit) throw new Error(json.error ?? "Lookup failed");
      select({ hit: json.hit });
    } catch (e) {
      setError(e instanceof Error && e.message ? e.message : "Lookup failed — try again.");
    }
    setSearching(false);
  }

  function select(sel: Selection) {
    setSelection(sel);
    if (sel.recent) {
      setQty(String(sel.recent.quantity));
      setUnit(sel.recent.unit);
    } else {
      setQty(sel.hit.servingGrams !== null ? "1" : "100");
      setUnit(sel.hit.servingGrams !== null ? "serving" : "g");
    }
  }

  function preview(): { calories: number | null } {
    if (!selection) return { calories: null };
    const quantity = toNum(qty);
    if (quantity === null || quantity <= 0) return { calories: null };
    if (selection.recent) {
      return rescaleNutrients(selection.recent.nutrients, selection.recent.quantity, quantity);
    }
    return scaleNutrients(selection.hit.per100g, quantity, unit, selection.hit.servingGrams);
  }

  function addSelection() {
    if (!selection || meal === null) return;
    const quantity = toNum(qty);
    if (quantity === null || quantity <= 0) return;
    const nutrients = preview() as ReturnType<typeof scaleNutrients>;

    startTransition(async () => {
      const res = await addDiaryEntry({
        date,
        meal,
        foodName: selection.hit.name,
        brand: selection.hit.brand,
        barcode: selection.hit.barcode,
        source: selection.recent ? selection.recent.source : selection.hit.source,
        quantity,
        unit: selection.recent ? selection.recent.unit : unit,
        servingGrams: selection.recent
          ? selection.recent.servingGrams
          : selection.hit.servingGrams,
        nutrients,
      });
      if (!res.ok) {
        setError(res.error);
        return;
      }
      successHaptic();
      router.refresh();
      onClose();
    });
  }

  function addEstimate() {
    if (!estimate || meal === null) return;
    startTransition(async () => {
      const res = await addDiaryEntry({
        date,
        meal,
        foodName: estimate.name,
        brand: null,
        barcode: null,
        source: "ai",
        quantity: estimate.quantityGrams ?? 1,
        unit: estimate.quantityGrams !== null ? "g" : "serving",
        servingGrams: null,
        nutrients: {
          calories: estimate.calories,
          proteinG: estimate.proteinG,
          carbsG: estimate.carbsG,
          fatG: estimate.fatG,
        },
      });
      if (!res.ok) {
        setError(res.error);
        return;
      }
      successHaptic();
      router.refresh();
      onClose();
    });
  }

  function runEstimate() {
    const text = aiText.trim();
    if (!text || aiBusy) return;
    setAiBusy(true);
    setError(null);
    void estimateFoodEntry({ text }).then((res) => {
      setAiBusy(false);
      if (!res.ok) {
        setError(res.error);
        return;
      }
      setEstimate(res.data);
    });
  }

  function createCustomFood() {
    if (!newName.trim() || creating) return;
    setCreating(true);
    setError(null);
    void addCustomFood({
      name: newName,
      brand: newBrand || null,
      caloriesPer100g: toNum(newKcal),
      proteinPer100g: toNum(newProtein),
      carbsPer100g: toNum(newCarbs),
      fatPer100g: toNum(newFat),
      servingGrams: toNum(newServing),
    }).then((res) => {
      setCreating(false);
      if (!res.ok) {
        setError(res.error);
        return;
      }
      setNewName("");
      setNewBrand("");
      setNewKcal("");
      setNewProtein("");
      setNewCarbs("");
      setNewFat("");
      setNewServing("");
      router.refresh();
    });
  }

  const previewCalories = preview().calories;

  return (
    <AnimatePresence>
      {open ? (
        <>
          <motion.button
            key="backdrop"
            type="button"
            aria-label="Close"
            className="fixed inset-0 z-50 bg-black/60"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={onClose}
          />
          <motion.div
            key="panel"
            className="fixed inset-x-0 bottom-0 z-50"
            initial={{ y: "100%" }}
            animate={{ y: 0 }}
            exit={{ y: "100%" }}
            transition={springGentle}
          >
            <div className="mx-auto flex max-h-[85dvh] min-h-[55dvh] w-full max-w-[480px] flex-col overflow-hidden rounded-t-[28px] bg-[#161618]">
              <div className="mx-auto mt-2.5 h-[5px] w-9 shrink-0 rounded-full bg-surface-3" />
              <header className="flex items-center justify-between px-5 pb-2 pt-3">
                <div className="flex items-center gap-2">
                  {selection || estimate ? (
                    <button
                      type="button"
                      aria-label="Back"
                      onClick={() => {
                        setSelection(null);
                        setEstimate(null);
                      }}
                      className="-ml-1.5 flex size-8 items-center justify-center rounded-full text-label-2"
                    >
                      <ChevronLeftIcon size={19} />
                    </button>
                  ) : null}
                  <h2 className="font-display text-title3 font-semibold">
                    {meal !== null ? MEAL_LABEL[meal] : ""}
                  </h2>
                </div>
                <button
                  type="button"
                  aria-label="Close"
                  onClick={onClose}
                  className="flex size-8 items-center justify-center rounded-full bg-surface-2 text-label-2"
                >
                  <XIcon size={15} />
                </button>
              </header>

              <div className="min-h-0 flex-1 overflow-y-auto px-5 pb-[calc(env(safe-area-inset-bottom)+20px)]">
                {selection ? (
                  <div className="pt-1">
                    <p className="text-body font-medium">{selection.hit.name}</p>
                    {selection.hit.brand ? (
                      <p className="mt-0.5 text-caption text-label-2">{selection.hit.brand}</p>
                    ) : null}
                    <div className="mt-4 flex items-end gap-3">
                      <Field
                        label="Amount"
                        value={qty}
                        onChange={setQty}
                        decimal
                        width="w-28"
                      />
                      {selection.recent ? (
                        <span className="pb-2.5 text-caption text-label-2">
                          {selection.recent.unit === "serving"
                            ? "servings"
                            : selection.recent.unit}
                        </span>
                      ) : (
                        <div className="flex-1 pb-0.5">
                          <Segmented
                            options={
                              selection.hit.servingGrams !== null
                                ? ([
                                    { value: "serving", label: "Serving" },
                                    { value: "g", label: "g" },
                                    { value: "ml", label: "ml" },
                                  ] as const)
                                : ([
                                    { value: "g", label: "g" },
                                    { value: "ml", label: "ml" },
                                  ] as const)
                            }
                            value={unit}
                            onChange={(u) => setUnit(u)}
                          />
                        </div>
                      )}
                    </div>
                    <p className="mt-3 text-caption text-label-2">
                      {previewCalories !== null
                        ? `= ${previewCalories} kcal`
                        : "Calories unknown for this amount"}
                    </p>
                    <motion.button
                      type="button"
                      disabled={busy || toNum(qty) === null}
                      onClick={addSelection}
                      whileTap={{ scale: 0.97 }}
                      transition={springSnappy}
                      className="mt-5 w-full rounded-xl bg-glow py-3 text-body font-semibold text-black disabled:opacity-50"
                    >
                      {busy ? "Adding…" : "Add to diary"}
                    </motion.button>
                  </div>
                ) : estimate ? (
                  <div className="pt-1">
                    <p className="flex items-center gap-1.5 text-caption text-label-2">
                      <SparkleIcon size={13} className="text-glow" /> AI draft — check the
                      numbers, they save only when you add.
                    </p>
                    <div className="mt-3 space-y-3">
                      <input
                        value={estimate.name}
                        onChange={(e) => setEstimate({ ...estimate, name: e.target.value })}
                        className="w-full rounded-lg bg-surface-2 px-3 py-2 text-body text-label focus:outline-none"
                      />
                      <div className="grid grid-cols-3 gap-2">
                        <Field
                          label="Portion"
                          value={estimate.quantityGrams?.toString() ?? ""}
                          onChange={(v) =>
                            setEstimate({ ...estimate, quantityGrams: toNum(v) })
                          }
                          unit="g"
                        />
                        <Field
                          label="Kcal"
                          value={estimate.calories?.toString() ?? ""}
                          onChange={(v) => setEstimate({ ...estimate, calories: toNum(v) })}
                        />
                        <Field
                          label="Protein"
                          value={estimate.proteinG?.toString() ?? ""}
                          onChange={(v) => setEstimate({ ...estimate, proteinG: toNum(v) })}
                          unit="g"
                          decimal
                        />
                        <Field
                          label="Carbs"
                          value={estimate.carbsG?.toString() ?? ""}
                          onChange={(v) => setEstimate({ ...estimate, carbsG: toNum(v) })}
                          unit="g"
                          decimal
                        />
                        <Field
                          label="Fat"
                          value={estimate.fatG?.toString() ?? ""}
                          onChange={(v) => setEstimate({ ...estimate, fatG: toNum(v) })}
                          unit="g"
                          decimal
                        />
                      </div>
                    </div>
                    <motion.button
                      type="button"
                      disabled={busy || !estimate.name.trim()}
                      onClick={addEstimate}
                      whileTap={{ scale: 0.97 }}
                      transition={springSnappy}
                      className="mt-5 w-full rounded-xl bg-glow py-3 text-body font-semibold text-black disabled:opacity-50"
                    >
                      {busy ? "Adding…" : "Add to diary"}
                    </motion.button>
                  </div>
                ) : (
                  <>
                    <Segmented
                      options={
                        [
                          { value: "search", label: "Search" },
                          { value: "recent", label: "Recent" },
                          { value: "mine", label: "Mine" },
                          { value: "ai", label: "AI" },
                        ] as const
                      }
                      value={tab}
                      onChange={(t) => {
                        setTab(t);
                        setError(null);
                      }}
                    />

                    {tab === "search" ? (
                      <div className="mt-3">
                        <div className="flex items-center gap-2">
                          <input
                            value={query}
                            onChange={(e) => runSearch(e.target.value)}
                            placeholder="Search foods…"
                            className="min-w-0 flex-1 rounded-lg bg-surface-2 px-3 py-2.5 text-body text-label placeholder:text-label-3 focus:outline-none"
                          />
                          <button
                            type="button"
                            onClick={() => setScanOpen((v) => !v)}
                            className={cn(
                              "shrink-0 rounded-lg px-3 py-2.5 text-caption font-medium",
                              scanOpen ? "bg-surface-3 text-label" : "bg-surface-2 text-label-2",
                            )}
                          >
                            Scan
                          </button>
                        </div>
                        {scanOpen ? (
                          <div className="mt-3">
                            <BarcodeScan onCode={(code) => void lookupBarcode(code)} />
                          </div>
                        ) : null}
                        <div className="mt-3 divide-y rounded-2xl bg-surface">
                          {searching ? (
                            <p className="px-4 py-3.5 text-caption text-label-3">Searching…</p>
                          ) : hits.length === 0 ? (
                            <p className="px-4 py-3.5 text-caption text-label-3">
                              {query.trim().length >= 2
                                ? "No results — try another spelling or the barcode."
                                : "Search the Open Food Facts database — millions of products."}
                            </p>
                          ) : (
                            hits.map((hit) => (
                              <HitRow
                                key={`${hit.barcode ?? hit.name}-${hit.brand ?? ""}`}
                                title={hit.name}
                                detail={hit.brand ?? undefined}
                                trailing={
                                  hit.per100g.calories !== null
                                    ? `${hit.per100g.calories} kcal/100g`
                                    : undefined
                                }
                                onTap={() => select({ hit })}
                              />
                            ))
                          )}
                        </div>
                      </div>
                    ) : null}

                    {tab === "recent" ? (
                      <div className="mt-3 divide-y rounded-2xl bg-surface">
                        {recents.length === 0 ? (
                          <p className="px-4 py-3.5 text-caption text-label-3">
                            Foods you log show up here for one-tap re-logging.
                          </p>
                        ) : (
                          recents.map((r) => (
                            <HitRow
                              key={`${r.foodName}-${r.brand ?? ""}`}
                              title={r.foodName}
                              detail={r.brand ?? undefined}
                              trailing={
                                r.nutrients.calories !== null
                                  ? `${r.nutrients.calories} kcal`
                                  : undefined
                              }
                              onTap={() =>
                                select({
                                  recent: r,
                                  hit: {
                                    name: r.foodName,
                                    brand: r.brand,
                                    barcode: r.barcode,
                                    per100g: r.nutrients,
                                    servingGrams: r.servingGrams,
                                    source: "search",
                                  },
                                })
                              }
                            />
                          ))
                        )}
                      </div>
                    ) : null}

                    {tab === "mine" ? (
                      <div className="mt-3">
                        <div className="divide-y rounded-2xl bg-surface">
                          {customFoods.length === 0 ? (
                            <p className="px-4 py-3.5 text-caption text-label-3">
                              Your own foods — create one below.
                            </p>
                          ) : (
                            customFoods.map((food) => (
                              <HitRow
                                key={food.customFoodId ?? food.name}
                                title={food.name}
                                detail={food.brand ?? undefined}
                                trailing={
                                  food.per100g.calories !== null
                                    ? `${food.per100g.calories} kcal/100g`
                                    : undefined
                                }
                                onTap={() => select({ hit: food })}
                              />
                            ))
                          )}
                        </div>
                        <div className="mt-4 rounded-2xl bg-surface p-4">
                          <p className="mb-3 text-caption2 font-semibold uppercase tracking-wide text-label-3">
                            New food (per 100 g)
                          </p>
                          <div className="space-y-2.5">
                            <input
                              value={newName}
                              onChange={(e) => setNewName(e.target.value)}
                              placeholder="Name"
                              className="w-full rounded-lg bg-surface-2 px-3 py-2 text-body text-label placeholder:text-label-3 focus:outline-none"
                            />
                            <input
                              value={newBrand}
                              onChange={(e) => setNewBrand(e.target.value)}
                              placeholder="Brand (optional)"
                              className="w-full rounded-lg bg-surface-2 px-3 py-2 text-body text-label placeholder:text-label-3 focus:outline-none"
                            />
                            <div className="grid grid-cols-4 gap-2">
                              <Field label="Kcal" value={newKcal} onChange={setNewKcal} />
                              <Field label="Protein" value={newProtein} onChange={setNewProtein} decimal />
                              <Field label="Carbs" value={newCarbs} onChange={setNewCarbs} decimal />
                              <Field label="Fat" value={newFat} onChange={setNewFat} decimal />
                            </div>
                            <Field
                              label="Serving size (optional)"
                              value={newServing}
                              onChange={setNewServing}
                              unit="g"
                              decimal
                              width="w-44"
                            />
                          </div>
                          <button
                            type="button"
                            disabled={creating || !newName.trim()}
                            onClick={createCustomFood}
                            className="mt-3 flex items-center gap-1.5 text-caption font-medium text-blue disabled:opacity-40"
                          >
                            <PlusIcon size={13} /> {creating ? "Saving…" : "Save food"}
                          </button>
                        </div>
                      </div>
                    ) : null}

                    {tab === "ai" ? (
                      <div className="mt-3">
                        <textarea
                          value={aiText}
                          onChange={(e) => setAiText(e.target.value)}
                          rows={3}
                          placeholder='Describe it — "Hähnchen mit Reis und ein Proteinshake"'
                          className="w-full resize-none rounded-xl bg-surface-2 px-3 py-2.5 text-body text-label placeholder:text-label-3 focus:outline-none"
                        />
                        <motion.button
                          type="button"
                          disabled={aiBusy || aiText.trim() === ""}
                          onClick={runEstimate}
                          whileTap={{ scale: 0.97 }}
                          transition={springSnappy}
                          className="mt-2 flex w-full items-center justify-center gap-2 rounded-xl bg-surface-2 py-2.5 text-body font-medium text-label disabled:opacity-40"
                        >
                          <SparkleIcon size={15} className="text-glow" />
                          {aiBusy ? "Estimating…" : "Estimate nutrition"}
                        </motion.button>
                        <p className="mt-2 text-caption text-label-3">
                          Drafts the numbers for what you describe — you review and add.
                          Never a target.
                        </p>
                      </div>
                    ) : null}
                  </>
                )}

                {error ? (
                  <p className="mt-3 text-center text-caption text-red">{error}</p>
                ) : null}
              </div>
            </div>
          </motion.div>
        </>
      ) : null}
    </AnimatePresence>
  );
}
