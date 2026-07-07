"use client";

import { motion } from "framer-motion";
import { springSnappy } from "@/lib/motion";
import { tapHaptic } from "@/lib/haptics";
import { cn } from "@/lib/cn";

// The core interaction of the whole app (spec §10): a spring-filled circle
// with a drawn check, plus a light haptic on native.
export function CheckItem({
  title,
  detail,
  color,
  checked,
  onToggle,
}: {
  title: string;
  detail?: string;
  /** Module accent as a hex literal (see lib/theme.ts). */
  color: string;
  checked: boolean;
  onToggle: () => void;
}) {
  return (
    <motion.button
      type="button"
      role="checkbox"
      aria-checked={checked}
      onClick={() => {
        tapHaptic();
        onToggle();
      }}
      whileTap={{ scale: 0.975 }}
      transition={springSnappy}
      className="flex w-full items-center gap-3.5 px-4 py-3 text-left"
    >
      <span className="relative size-[26px] shrink-0 rounded-full border-[1.5px] border-label-4">
        <motion.span
          className="absolute -inset-[1.5px] rounded-full"
          style={{ backgroundColor: color }}
          initial={false}
          animate={{ scale: checked ? 1 : 0.3, opacity: checked ? 1 : 0 }}
          transition={springSnappy}
        />
        <svg
          viewBox="0 0 24 24"
          className="absolute inset-0 size-full p-[5px]"
          fill="none"
        >
          <motion.path
            d="M4.5 12.8l4.7 4.7L19.5 6.8"
            stroke="rgba(0,0,0,0.82)"
            strokeWidth={3}
            strokeLinecap="round"
            strokeLinejoin="round"
            initial={false}
            animate={{ pathLength: checked ? 1 : 0, opacity: checked ? 1 : 0 }}
            transition={springSnappy}
          />
        </svg>
      </span>

      <span className="min-w-0 flex-1">
        <span
          className={cn(
            "block truncate text-body transition-colors duration-200",
            checked ? "text-label-3" : "text-label",
          )}
        >
          {title}
        </span>
        {detail ? (
          <span
            className={cn(
              "mt-0.5 block truncate text-caption transition-colors duration-200",
              checked ? "text-label-4" : "text-label-2",
            )}
          >
            {detail}
          </span>
        ) : null}
      </span>
    </motion.button>
  );
}
