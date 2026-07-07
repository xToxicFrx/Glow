"use client";

import { useState, useTransition } from "react";
import { Card } from "@/components/ui/Card";
import { DeleteButton } from "@/components/ui/DeleteButton";
import { Segmented } from "@/components/ui/Segmented";
import { PlusIcon } from "@/components/icons";
import { addSkinProduct, deleteSkinProduct } from "@/modules/skin/actions";
import { formatShortDate, todayISO } from "@/lib/dates";
import type { SkinProduct } from "@/modules/skin/queries";
import { cn } from "@/lib/cn";

const CATEGORY_OPTIONS = [
  { value: "cleanser", label: "Cleanser" },
  { value: "moisturizer", label: "Moisturizer" },
  { value: "spf", label: "SPF" },
  { value: "other", label: "Other" },
] as const;

export function ProductsSection({ products }: { products: SkinProduct[] }) {
  const [adding, setAdding] = useState(false);
  const [name, setName] = useState("");
  const [category, setCategory] = useState<string>("cleanser");
  const [startedOn, setStartedOn] = useState(todayISO());
  const [busy, startTransition] = useTransition();

  function submit() {
    const trimmed = name.trim();
    if (!trimmed) return;
    startTransition(async () => {
      const result = await addSkinProduct({
        name: trimmed,
        category,
        startedOn,
      });
      if (result.ok) {
        setName("");
        setAdding(false);
      }
    });
  }

  return (
    <>
      <div className="mb-2.5 mt-7 flex items-center justify-between px-1">
        <h2 className="text-caption2 font-semibold uppercase tracking-[0.08em] text-label-2">
          Products
        </h2>
        <button
          type="button"
          onClick={() => setAdding((v) => !v)}
          className="flex items-center gap-1 text-caption font-medium text-blue"
        >
          <PlusIcon size={14} />
          {adding ? "Close" : "Add"}
        </button>
      </div>

      <Card className={cn("divide-y", busy && "opacity-60")}>
        {adding ? (
          <div className="space-y-3 px-4 py-3.5">
            <input
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Product name"
              className="w-full bg-transparent text-body text-label placeholder:text-label-3 focus:outline-none"
            />
            <Segmented
              options={CATEGORY_OPTIONS}
              value={category as (typeof CATEGORY_OPTIONS)[number]["value"]}
              onChange={setCategory}
            />
            <div className="flex items-center justify-between gap-3">
              <label className="text-caption text-label-2" htmlFor="product-date">
                Started
              </label>
              <input
                id="product-date"
                type="date"
                value={startedOn}
                onChange={(e) => setStartedOn(e.target.value)}
                className="rounded-lg bg-surface-2 px-3 py-1.5 text-caption text-label focus:outline-none"
              />
            </div>
            <button
              type="button"
              disabled={busy || name.trim().length === 0}
              onClick={submit}
              className="w-full rounded-xl bg-surface-2 py-2.5 text-body font-semibold text-label disabled:opacity-40"
            >
              Add product
            </button>
          </div>
        ) : null}

        {products.length === 0 && !adding ? (
          <p className="px-4 py-4 text-caption text-label-3">
            Nothing logged yet — add what’s on your shelf.
          </p>
        ) : (
          products.map((p) => (
            <div key={p.id} className="flex items-center gap-3 px-4 py-3">
              <div className="min-w-0 flex-1">
                <p className="truncate text-body">{p.name}</p>
                <p className="mt-0.5 text-caption text-label-2">
                  {[
                    p.category
                      ? p.category === "spf"
                        ? "SPF"
                        : p.category[0]?.toUpperCase() + p.category.slice(1)
                      : null,
                    p.startedOn ? `since ${formatShortDate(p.startedOn)}` : null,
                  ]
                    .filter(Boolean)
                    .join(" · ") || "—"}
                </p>
              </div>
              <DeleteButton
                onConfirm={() =>
                  startTransition(async () => {
                    await deleteSkinProduct({ id: p.id });
                  })
                }
              />
            </div>
          ))
        )}
      </Card>
    </>
  );
}
