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

/** Whether a module counted on a given day — feeds streaks + WeekStrip. */
export type DaySatisfaction = Record<ModuleId, boolean>;

export type WeekDay = {
  /** ISO date, local timezone. */
  date: string;
  satisfaction: DaySatisfaction;
};

export type StreakSummary = Record<StreakModule, number>;
