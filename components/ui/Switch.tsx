"use client";

import { motion } from "framer-motion";
import { springSnappy } from "@/lib/motion";
import { tapHaptic } from "@/lib/haptics";

/** iOS-style toggle. */
export function Switch({
  checked,
  onChange,
  disabled,
  label,
}: {
  checked: boolean;
  onChange: (next: boolean) => void;
  disabled?: boolean;
  label?: string;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      disabled={disabled}
      onClick={() => {
        tapHaptic();
        onChange(!checked);
      }}
      className="relative h-[31px] w-[51px] shrink-0 rounded-full transition-colors duration-200 disabled:opacity-50"
      style={{
        backgroundColor: checked ? "var(--module-nutrition)" : "var(--surface-3)",
      }}
    >
      <motion.span
        className="absolute top-[2px] size-[27px] rounded-full bg-white shadow-[0_2px_5px_rgba(0,0,0,0.35)]"
        initial={false}
        animate={{ left: checked ? 22 : 2 }}
        transition={springSnappy}
      />
    </button>
  );
}
