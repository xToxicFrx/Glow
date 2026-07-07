import { addDays, todayISO } from "@/lib/dates";
import type {
  DaySatisfaction,
  StreakSummary,
  TodayData,
  TodayItem,
  WeekDay,
} from "@/lib/types/domain";

// Preview-mode data (no Supabase project): same TodayData shape the live
// loader produces, so the components can't drift between modes. Everything
// here is checkable to keep the full completion moment demoable.

const items: TodayItem[] = [
  { kind: "check", target: "daily_log", id: "style-fit", module: "style", title: "Log today’s fit", detail: "One photo, private", checked: false },
  { kind: "check", target: "daily_log", id: "skin-AM", module: "skin", title: "AM routine", detail: "Cleanser · Vitamin C · Moisturizer · SPF", checked: false },
  { kind: "check", target: "daily_log", id: "skin-PM", module: "skin", title: "PM routine", detail: "Cleanser · Retinal · Moisturizer", checked: false },
  { kind: "check", target: "daily_log", id: "fitness-session", module: "fitness", title: "Log training", detail: "Climbing · 90 min", checked: false },
  { kind: "check", target: "daily_log", id: "fitness-mobility", module: "fitness", title: "Stretch after training", detail: "10 min post-session", checked: false },
  { kind: "check", target: "daily_log", id: "nutrition-protein", module: "nutrition", title: "Protein at each meal", checked: false },
  { kind: "check", target: "daily_log", id: "nutrition-hydration", module: "nutrition", title: "Hydrated", detail: "Across the whole day", checked: false },
  { kind: "check", target: "daily_log", id: "nutrition-prefuel", module: "nutrition", title: "Ate before training", checked: false },
  { kind: "check", target: "daily_log", id: "nutrition-plants", module: "nutrition", title: "Fruit or veg today", checked: false },
];

/** Streak counts through *yesterday* — today's live checklist adds on top. */
const baseStreaks: StreakSummary = {
  style: 6,
  skin: 12,
  fitness: 9,
  nutrition: 4,
  overall: 4,
};

/** The 6 days before today, hand-tuned to stay consistent with the base streaks. */
function pastDays(today: string): WeekDay[] {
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

export function mockTodayData(): TodayData {
  const today = todayISO();
  return {
    date: today,
    live: false,
    items,
    baseStreaks,
    pastDays: pastDays(today),
  };
}
