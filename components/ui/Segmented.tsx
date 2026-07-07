"use client";

import { cn } from "@/lib/cn";
import { tapHaptic } from "@/lib/haptics";

/** Compact iOS segmented control for short option sets. */
export function Segmented<T extends string>({
  options,
  value,
  onChange,
}: {
  options: readonly { value: T; label: string }[];
  value: T;
  onChange: (next: T) => void;
}) {
  return (
    <div className="flex rounded-lg bg-surface-2 p-0.5">
      {options.map((opt) => (
        <button
          key={opt.value}
          type="button"
          onClick={() => {
            tapHaptic();
            onChange(opt.value);
          }}
          className={cn(
            "flex-1 rounded-md px-2.5 py-1 text-caption font-medium transition-colors duration-150",
            opt.value === value
              ? "bg-surface-3 text-label"
              : "text-label-2",
          )}
        >
          {opt.label}
        </button>
      ))}
    </div>
  );
}
