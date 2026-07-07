export const MODULES = ["style", "skin", "fitness", "nutrition"] as const;
export type ModuleId = (typeof MODULES)[number];
export type StreakModule = ModuleId | "overall";

export const MODULE_LABEL: Record<ModuleId, string> = {
  style: "Style",
  skin: "Skin",
  fitness: "Fitness",
  nutrition: "Nutrition",
};

/** One row on the Today checklist. */
export type ChecklistItem = {
  id: string;
  module: ModuleId;
  title: string;
  detail?: string;
};

/**
 * A tappable check on Today. `target` routes the toggle to the right
 * mutation: routine steps / habits write daily_logs, stretch checks write
 * fitness_sessions.mobility_done.
 */
export type TodayCheckItem = {
  kind: "check";
  id: string;
  module: ModuleId;
  title: string;
  detail?: string;
  checked: boolean;
  target: "daily_log" | "session_mobility";
};

/** A derived row (fit logged, session logged): shows state, taps navigate. */
export type TodayLinkItem = {
  kind: "link";
  id: string;
  module: ModuleId;
  title: string;
  detail?: string;
  done: boolean;
  href: string;
  /**
   * Whether `done` gates the module's day-completion. The fit-of-day link
   * counts; the "Log training" link never does — rest days satisfy fitness
   * (docs/PROPOSAL.md §3).
   */
  counts: boolean;
};

export type TodayItem = TodayCheckItem | TodayLinkItem;

/** Everything the Today screen needs — built from Supabase when configured, from mock otherwise. */
export type TodayData = {
  date: string;
  live: boolean;
  items: TodayItem[];
  /** Streaks through yesterday; today's live progress adds on top client-side. */
  baseStreaks: StreakSummary;
  /** The 6 days before today, for the WeekStrip. */
  pastDays: WeekDay[];
};

/** Whether a module counted on a given day — feeds streaks + WeekStrip. */
export type DaySatisfaction = Record<ModuleId, boolean>;

export type WeekDay = {
  /** ISO date, local timezone. */
  date: string;
  satisfaction: DaySatisfaction;
};

export type StreakSummary = Record<StreakModule, number>;
