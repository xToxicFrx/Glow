"use client";

import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";
import { todayISO } from "@/lib/dates";

// Optimistic state for today's checklist (spec §5). Phase 2: persisted to
// localStorage so the preview survives reloads. Phase 3: toggle() will also
// fire the daily_logs upsert server action; this store stays the UI truth.

type ChecklistState = {
  date: string;
  checked: Record<string, boolean>;
  toggle: (id: string) => void;
  /** Live mode: server truth replaces whatever is stored. */
  hydrate: (date: string, checked: Record<string, boolean>) => void;
  /** Reset silently when the device crosses midnight (lib/dates.ts owns "today"). */
  ensureToday: () => void;
};

export const useChecklist = create<ChecklistState>()(
  persist(
    (set, get) => ({
      date: todayISO(),
      checked: {},
      toggle: (id) =>
        set((s) => ({ checked: { ...s.checked, [id]: !s.checked[id] } })),
      hydrate: (date, checked) => set({ date, checked }),
      ensureToday: () => {
        const today = todayISO();
        if (get().date !== today) set({ date: today, checked: {} });
      },
    }),
    {
      name: "glow:today-checklist",
      storage: createJSONStorage(() => localStorage),
      // Hydrate manually after mount — keeps server and first client render
      // identical (no hydration mismatch), then checks pop in.
      skipHydration: true,
    },
  ),
);
