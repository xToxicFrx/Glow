import type { Transition } from "framer-motion";

// Spring vocabulary (spec §6/§10, MOTION_INTENSITY 6): everything moves on
// springs, nothing on linear ease. Three tiers, reused everywhere.

/** Snappy — checkbox fills, taps, small state flips. */
export const springSnappy: Transition = {
  type: "spring",
  stiffness: 520,
  damping: 32,
  mass: 0.8,
};

/** Standard — rows, chips, counters. */
export const springStandard: Transition = {
  type: "spring",
  stiffness: 320,
  damping: 30,
  mass: 0.9,
};

/** Gentle — screen enters, larger surfaces. */
export const springGentle: Transition = {
  type: "spring",
  stiffness: 240,
  damping: 28,
  mass: 1,
};
