"use client";

import { motion } from "framer-motion";
import { springStandard } from "@/lib/motion";
import { weekdayLetter } from "@/lib/dates";
import { MODULES, type WeekDay } from "@/lib/types/domain";
import { MODULE_COLOR } from "@/lib/theme";
import { cn } from "@/lib/cn";

// 7-day completion strip (spec §7.1): one column per day, one dot per module.
// Dots only — deliberately no numbers or percentages.
export function WeekStrip({ days, todayIso }: { days: WeekDay[]; todayIso: string }) {
  return (
    <div className="flex justify-between rounded-2xl bg-surface px-5 py-4">
      {days.map((day, i) => {
        const isToday = day.date === todayIso;
        return (
          <motion.div
            key={day.date}
            className="flex flex-col items-center gap-2"
            initial={{ opacity: 0, y: 4 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ ...springStandard, delay: i * 0.035 }}
          >
            <span
              className={cn(
                "text-caption2 font-semibold",
                isToday ? "text-glow" : "text-label-3",
              )}
            >
              {weekdayLetter(day.date)}
            </span>
            <span className="flex flex-col gap-[4px]">
              {MODULES.map((m) => (
                <span
                  key={m}
                  className="size-[5px] rounded-full"
                  style={{
                    backgroundColor: day.satisfaction[m]
                      ? MODULE_COLOR[m]
                      : "var(--surface-3)",
                  }}
                />
              ))}
            </span>
          </motion.div>
        );
      })}
    </div>
  );
}
