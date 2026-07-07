"use client";

import { motion } from "framer-motion";
import { springSnappy } from "@/lib/motion";
import { FlameIcon } from "@/components/icons";
import { MODULE_COLOR } from "@/lib/theme";
import { MODULE_LABEL, MODULES, type StreakSummary } from "@/lib/types/domain";
import { cn } from "@/lib/cn";

// The overall glow streak + one chip per module (spec §7.1). The number
// re-springs on change — that IS the streak-increment celebration (§10):
// noticeable, never a takeover.
export function GlowHero({
  streaks,
  complete,
}: {
  /** Display values including today's live progress. */
  streaks: StreakSummary;
  /** All four modules done today. */
  complete: boolean;
}) {
  const overall = streaks.overall;

  return (
    <div className="relative overflow-hidden rounded-3xl bg-surface p-6">
      <div
        aria-hidden
        className={cn(
          "pointer-events-none absolute -left-14 -top-24 size-60 rounded-full blur-3xl transition-opacity duration-700",
          complete ? "opacity-40" : "opacity-20",
        )}
        style={{
          background:
            "radial-gradient(circle, #ffd60a 0%, rgba(255,159,10,0.5) 55%, transparent 78%)",
        }}
      />

      <div className="relative flex items-start justify-between">
        <div>
          <div className="flex items-baseline gap-2">
            <motion.span
              key={overall}
              initial={{ scale: 0.55, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              transition={springSnappy}
              className="font-display text-hero font-bold"
            >
              {overall}
            </motion.span>
            <span className="font-display text-title3 font-semibold text-label-2">
              {overall === 1 ? "day" : "days"}
            </span>
          </div>
          <p className="mt-1.5 text-caption2 font-semibold uppercase tracking-[0.08em] text-glow">
            Glow streak
          </p>
          <p className="mt-1 text-caption text-label-2">
            {overall > 0
              ? "All four areas, every day"
              : "Finish all four areas to light it up"}
          </p>
        </div>
        <FlameIcon
          size={30}
          className={cn(
            "text-glow transition-[filter] duration-700",
            complete
              ? "drop-shadow-[0_0_14px_rgba(255,214,10,0.6)]"
              : "drop-shadow-[0_0_8px_rgba(255,214,10,0.25)]",
          )}
        />
      </div>

      <div className="relative mt-5 flex flex-wrap gap-2">
        {MODULES.map((m) => {
          const count = streaks[m];
          return (
            <span
              key={m}
              className="flex items-center gap-1.5 rounded-full bg-surface-2 px-3 py-1.5 text-caption font-medium text-label-2"
            >
              <span
                className="size-1.5 rounded-full"
                style={{ backgroundColor: MODULE_COLOR[m] }}
              />
              {MODULE_LABEL[m]}
              {count > 0 ? ` ${count}` : ""}
            </span>
          );
        })}
      </div>
    </div>
  );
}
