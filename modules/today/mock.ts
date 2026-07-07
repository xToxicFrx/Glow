import { addDays, todayISO } from "@/lib/dates";
import type {
  ChecklistItem,
  DaySatisfaction,
  StreakSummary,
  WeekDay,
} from "@/lib/types/domain";

// Phase 2 mock data (spec §12.2) — realistic shapes to lock the design.
// Replaced by Supabase queries in phase 3; the components won't change.

export const mockChecklist: ChecklistItem[] = [
  { id: "style-fit", module: "style", title: "Log today's fit", detail: "One photo, private" },
  { id: "skin-am", module: "skin", title: "AM routine", detail: "Cleanser · Vitamin C · Moisturizer · SPF" },
  { id: "skin-pm", module: "skin", title: "PM routine", detail: "Cleanser · Retinal · Moisturizer" },
  { id: "fitness-session", module: "fitness", title: "Log training", detail: "Climbing · 90 min" },
  { id: "fitness-mobility", module: "fitness", title: "Stretch after training", detail: "10 min post-session" },
  { id: "nutrition-protein", module: "nutrition", title: "Protein at each meal" },
  { id: "nutrition-hydration", module: "nutrition", title: "Hydrated", detail: "Across the whole day" },
  { id: "nutrition-prefuel", module: "nutrition", title: "Ate before training" },
  { id: "nutrition-plants", module: "nutrition", title: "Fruit or veg today" },
];

/** Streak counts through *yesterday* — today's live checklist adds on top. */
export const mockBaseStreaks: StreakSummary = {
  style: 6,
  skin: 12,
  fitness: 9,
  nutrition: 4,
  overall: 4,
};

/** The 6 days before today, hand-tuned to stay consistent with the base streaks. */
export function mockPastDays(today = todayISO()): WeekDay[] {
  const pattern: DaySatisfaction[] = [
    { style: true, skin: true, fitness: true, nutrition: false },
    { style: true, skin: true, fitness: true, nutrition: false },
    { style: true, skin: true, fitness: true, nutrition: true },
    { style: true, skin: true, fitness: true, nutrition: true },
    { style: true, skin: true, fitness: true, nutrition: true },
    { style: true, skin: true, fitness: true, nutrition: true },
  ];
  return pattern.map((satisfaction, i) => ({
    date: addDays(today, i - 6),
    satisfaction,
  }));
}
