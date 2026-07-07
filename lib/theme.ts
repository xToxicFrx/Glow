import type { ModuleId, StreakModule } from "@/lib/types/domain";

// Hex twins of the CSS custom properties in app/globals.css — needed where
// colors are animated or composed in JS (framer-motion can't spring a
// var() reference). Keep both files in sync.

export const GLOW = "#ffd60a";

export const MODULE_COLOR: Record<ModuleId, string> = {
  style: "#ff375f",
  skin: "#64d2ff",
  fitness: "#ff9f0a",
  nutrition: "#30d158",
};

export const STREAK_COLOR: Record<StreakModule, string> = {
  ...MODULE_COLOR,
  overall: GLOW,
};
