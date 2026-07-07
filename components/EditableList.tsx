"use client";

import { useRef, useState } from "react";
import {
  ChevronDownIcon,
  ChevronUpIcon,
  MinusIcon,
  PlusIcon,
} from "@/components/icons";
import { cn } from "@/lib/cn";

export type EditableItem = { id: string; name: string };

/**
 * Ordered-list editor used for routine steps and habits: rename inline
 * (saves on blur), reorder with up/down, remove, append. The parent owns
 * persistence — rows show fresh server state after each mutation.
 */
export function EditableList({
  items,
  placeholder,
  busy,
  onAdd,
  onRename,
  onMove,
  onRemove,
}: {
  items: EditableItem[];
  placeholder: string;
  busy: boolean;
  onAdd: (name: string) => void;
  onRename: (id: string, name: string) => void;
  onMove: (id: string, direction: "up" | "down") => void;
  onRemove: (id: string) => void;
}) {
  const [draft, setDraft] = useState("");
  const drafts = useRef(new Map<string, string>());

  function add() {
    const name = draft.trim();
    if (!name) return;
    onAdd(name);
    setDraft("");
  }

  return (
    <div className={cn("divide-y transition-opacity", busy && "opacity-60")}>
      {items.map((item, i) => (
        <div key={item.id} className="flex items-center gap-2 py-1.5 pl-4 pr-2">
          <input
            defaultValue={item.name}
            onChange={(e) => drafts.current.set(item.id, e.target.value)}
            onBlur={() => {
              const next = drafts.current.get(item.id)?.trim();
              if (next && next !== item.name) onRename(item.id, next);
            }}
            className="min-w-0 flex-1 bg-transparent py-1.5 text-body text-label focus:outline-none"
          />
          <button
            type="button"
            aria-label="Move up"
            disabled={i === 0 || busy}
            onClick={() => onMove(item.id, "up")}
            className="flex size-8 items-center justify-center rounded-full text-label-3 disabled:opacity-30"
          >
            <ChevronUpIcon size={16} />
          </button>
          <button
            type="button"
            aria-label="Move down"
            disabled={i === items.length - 1 || busy}
            onClick={() => onMove(item.id, "down")}
            className="flex size-8 items-center justify-center rounded-full text-label-3 disabled:opacity-30"
          >
            <ChevronDownIcon size={16} />
          </button>
          <button
            type="button"
            aria-label={`Remove ${item.name}`}
            disabled={busy}
            onClick={() => onRemove(item.id)}
            className="flex size-8 items-center justify-center rounded-full text-red disabled:opacity-30"
          >
            <MinusIcon size={16} />
          </button>
        </div>
      ))}

      <div className="flex items-center gap-2 py-1.5 pl-4 pr-2">
        <input
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter") {
              e.preventDefault();
              add();
            }
          }}
          placeholder={placeholder}
          className="min-w-0 flex-1 bg-transparent py-1.5 text-body text-label placeholder:text-label-3 focus:outline-none"
        />
        <button
          type="button"
          aria-label="Add"
          disabled={busy || draft.trim().length === 0}
          onClick={add}
          className="mr-1 flex size-8 items-center justify-center rounded-full bg-surface-2 text-label-2 disabled:opacity-30"
        >
          <PlusIcon size={15} />
        </button>
      </div>
    </div>
  );
}
