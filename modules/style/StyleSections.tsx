"use client";

import { useState, useTransition } from "react";
import { Card } from "@/components/ui/Card";
import { DeleteButton } from "@/components/ui/DeleteButton";
import { Segmented } from "@/components/ui/Segmented";
import { LinkOutIcon, PlusIcon } from "@/components/icons";
import {
  addSewingProject,
  addSignaturePiece,
  addWishlistItem,
  deleteStyleItem,
  setSewingStatus,
} from "@/modules/style/actions";
import type {
  SewingProject,
  SignaturePiece,
  WishlistItem,
} from "@/modules/style/queries";
import { formatShortDate } from "@/lib/dates";
import type { Fit } from "@/modules/style/queries";
import { cn } from "@/lib/cn";

function SectionHeader({
  title,
  adding,
  onToggle,
}: {
  title: string;
  adding: boolean;
  onToggle: () => void;
}) {
  return (
    <div className="mb-2.5 mt-7 flex items-center justify-between px-1">
      <h2 className="text-caption2 font-semibold uppercase tracking-[0.08em] text-label-2">
        {title}
      </h2>
      <button
        type="button"
        onClick={onToggle}
        className="flex items-center gap-1 text-caption font-medium text-blue"
      >
        <PlusIcon size={14} />
        {adding ? "Close" : "Add"}
      </button>
    </div>
  );
}

const PRIORITY_OPTIONS = [
  { value: "low", label: "Low" },
  { value: "medium", label: "Medium" },
  { value: "high", label: "High" },
] as const;

const PRIORITY_STYLE: Record<WishlistItem["priority"], string> = {
  high: "text-module-style",
  medium: "text-module-fitness",
  low: "text-label-2",
};

export function WishlistSection({ items }: { items: WishlistItem[] }) {
  const [adding, setAdding] = useState(false);
  const [title, setTitle] = useState("");
  const [link, setLink] = useState("");
  const [priority, setPriority] = useState<string>("medium");
  const [busy, startTransition] = useTransition();

  function submit() {
    if (!title.trim()) return;
    startTransition(async () => {
      const result = await addWishlistItem({ title, link, priority });
      if (result.ok) {
        setTitle("");
        setLink("");
        setAdding(false);
      }
    });
  }

  return (
    <>
      <SectionHeader title="Wishlist" adding={adding} onToggle={() => setAdding((v) => !v)} />
      <Card className={cn("divide-y", busy && "opacity-60")}>
        {adding ? (
          <div className="space-y-3 px-4 py-3.5">
            <input
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Item"
              className="w-full bg-transparent text-body text-label placeholder:text-label-3 focus:outline-none"
            />
            <input
              value={link}
              onChange={(e) => setLink(e.target.value)}
              placeholder="Link (optional)"
              inputMode="url"
              className="w-full bg-transparent text-caption text-label placeholder:text-label-3 focus:outline-none"
            />
            <Segmented
              options={PRIORITY_OPTIONS}
              value={priority as (typeof PRIORITY_OPTIONS)[number]["value"]}
              onChange={setPriority}
            />
            <button
              type="button"
              disabled={busy || title.trim().length === 0}
              onClick={submit}
              className="w-full rounded-xl bg-surface-2 py-2.5 text-body font-semibold text-label disabled:opacity-40"
            >
              Add to wishlist
            </button>
          </div>
        ) : null}

        {items.length === 0 && !adding ? (
          <p className="px-4 py-4 text-caption text-label-3">
            Empty — add pieces you’re hunting for.
          </p>
        ) : (
          items.map((item) => (
            <div key={item.id} className="flex items-center gap-3 px-4 py-3">
              <div className="min-w-0 flex-1">
                <p className="truncate text-body">{item.title}</p>
                <p className={cn("mt-0.5 text-caption font-medium", PRIORITY_STYLE[item.priority])}>
                  {item.priority === "high"
                    ? "High priority"
                    : item.priority === "low"
                      ? "Low priority"
                      : "Medium priority"}
                </p>
              </div>
              {item.link ? (
                <a
                  href={item.link}
                  target="_blank"
                  rel="noreferrer"
                  aria-label={`Open link for ${item.title}`}
                  className="flex size-8 items-center justify-center rounded-full text-blue"
                >
                  <LinkOutIcon size={16} />
                </a>
              ) : null}
              <DeleteButton
                onConfirm={() =>
                  startTransition(async () => {
                    await deleteStyleItem({ id: item.id });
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

export function SignatureSection({ items }: { items: SignaturePiece[] }) {
  const [adding, setAdding] = useState(false);
  const [title, setTitle] = useState("");
  const [notes, setNotes] = useState("");
  const [busy, startTransition] = useTransition();

  function submit() {
    if (!title.trim()) return;
    startTransition(async () => {
      const result = await addSignaturePiece({ title, notes });
      if (result.ok) {
        setTitle("");
        setNotes("");
        setAdding(false);
      }
    });
  }

  return (
    <>
      <SectionHeader
        title="Signature pieces"
        adding={adding}
        onToggle={() => setAdding((v) => !v)}
      />
      <Card className={cn("divide-y", busy && "opacity-60")}>
        {adding ? (
          <div className="space-y-3 px-4 py-3.5">
            <input
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Piece (e.g. the leather jacket)"
              className="w-full bg-transparent text-body text-label placeholder:text-label-3 focus:outline-none"
            />
            <input
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Why it defines the look (optional)"
              className="w-full bg-transparent text-caption text-label placeholder:text-label-3 focus:outline-none"
            />
            <button
              type="button"
              disabled={busy || title.trim().length === 0}
              onClick={submit}
              className="w-full rounded-xl bg-surface-2 py-2.5 text-body font-semibold text-label disabled:opacity-40"
            >
              Add piece
            </button>
          </div>
        ) : null}

        {items.length === 0 && !adding ? (
          <p className="px-4 py-4 text-caption text-label-3">
            The short list that defines the look — keep it under five.
          </p>
        ) : (
          items.map((item) => (
            <div key={item.id} className="flex items-center gap-3 px-4 py-3">
              <div className="min-w-0 flex-1">
                <p className="truncate text-body">{item.title}</p>
                {item.notes ? (
                  <p className="mt-0.5 truncate text-caption text-label-2">{item.notes}</p>
                ) : null}
              </div>
              <DeleteButton
                onConfirm={() =>
                  startTransition(async () => {
                    await deleteStyleItem({ id: item.id });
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

const STATUS_OPTIONS = [
  { value: "planning", label: "Plan" },
  { value: "cutting", label: "Cut" },
  { value: "sewing", label: "Sew" },
  { value: "done", label: "Done" },
] as const;

export function SewingSection({ items }: { items: SewingProject[] }) {
  const [adding, setAdding] = useState(false);
  const [title, setTitle] = useState("");
  const [notes, setNotes] = useState("");
  const [busy, startTransition] = useTransition();

  function submit() {
    if (!title.trim()) return;
    startTransition(async () => {
      const result = await addSewingProject({ title, notes });
      if (result.ok) {
        setTitle("");
        setNotes("");
        setAdding(false);
      }
    });
  }

  return (
    <>
      <SectionHeader
        title="Sewing projects"
        adding={adding}
        onToggle={() => setAdding((v) => !v)}
      />
      <Card className={cn("divide-y", busy && "opacity-60")}>
        {adding ? (
          <div className="space-y-3 px-4 py-3.5">
            <input
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Project"
              className="w-full bg-transparent text-body text-label placeholder:text-label-3 focus:outline-none"
            />
            <input
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Fabric, pattern, ideas (optional)"
              className="w-full bg-transparent text-caption text-label placeholder:text-label-3 focus:outline-none"
            />
            <button
              type="button"
              disabled={busy || title.trim().length === 0}
              onClick={submit}
              className="w-full rounded-xl bg-surface-2 py-2.5 text-body font-semibold text-label disabled:opacity-40"
            >
              Add project
            </button>
          </div>
        ) : null}

        {items.length === 0 && !adding ? (
          <p className="px-4 py-4 text-caption text-label-3">
            Planning → cutting → sewing → done.
          </p>
        ) : (
          items.map((item) => (
            <div key={item.id} className="space-y-2.5 px-4 py-3">
              <div className="flex items-center gap-3">
                <div className="min-w-0 flex-1">
                  <p className="truncate text-body">{item.title}</p>
                  {item.notes ? (
                    <p className="mt-0.5 truncate text-caption text-label-2">
                      {item.notes}
                    </p>
                  ) : null}
                </div>
                <DeleteButton
                  onConfirm={() =>
                    startTransition(async () => {
                      await deleteStyleItem({ id: item.id });
                    })
                  }
                />
              </div>
              <Segmented
                options={STATUS_OPTIONS}
                value={item.status}
                onChange={(status) =>
                  startTransition(async () => {
                    await setSewingStatus({ id: item.id, status });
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

export function FitsGrid({ fits }: { fits: Fit[] }) {
  if (fits.length === 0) return null;
  return (
    <>
      <div className="mb-2.5 mt-7 px-1">
        <h2 className="text-caption2 font-semibold uppercase tracking-[0.08em] text-label-2">
          Past fits
        </h2>
      </div>
      <div className="grid grid-cols-3 gap-1.5">
        {fits.map((fit) => (
          <a
            key={fit.date}
            href={fit.url}
            target="_blank"
            rel="noreferrer"
            className="relative overflow-hidden rounded-xl bg-surface"
          >
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={fit.url}
              alt={`Fit of ${formatShortDate(fit.date)}`}
              loading="lazy"
              className="aspect-[3/4] w-full object-cover"
            />
            <span className="absolute bottom-1 left-1.5 text-caption2 font-medium text-white drop-shadow">
              {formatShortDate(fit.date)}
            </span>
          </a>
        ))}
      </div>
    </>
  );
}
