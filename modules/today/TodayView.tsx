"use client";

import Link from "next/link";
import { useEffect, useMemo, useRef } from "react";
import { ScreenHeader } from "@/components/ScreenHeader";
import { CheckItem } from "@/components/CheckItem";
import { WeekStrip } from "@/components/WeekStrip";
import { StreakBadge } from "@/components/StreakBadge";
import { Card } from "@/components/ui/Card";
import { GearIcon } from "@/components/icons";
import { GlowHero } from "@/modules/today/GlowHero";
import { mockBaseStreaks, mockChecklist, mockPastDays } from "@/modules/today/mock";
import { useChecklist } from "@/stores/checklist";
import { formatHeaderDate, todayISO } from "@/lib/dates";
import { isOverallSatisfied } from "@/lib/streaks";
import { successHaptic } from "@/lib/haptics";
import { MODULE_COLOR } from "@/lib/theme";
import {
  MODULE_LABEL,
  MODULES,
  type ChecklistItem,
  type DaySatisfaction,
  type StreakSummary,
  type WeekDay,
} from "@/lib/types/domain";

export function TodayView() {
  const checked = useChecklist((s) => s.checked);
  const toggle = useChecklist((s) => s.toggle);

  useEffect(() => {
    void useChecklist.persist.rehydrate();
    useChecklist.getState().ensureToday();
  }, []);

  const today = todayISO();

  const byModule = useMemo(() => {
    const groups = Object.fromEntries(
      MODULES.map((m) => [m, [] as ChecklistItem[]]),
    ) as Record<(typeof MODULES)[number], ChecklistItem[]>;
    for (const item of mockChecklist) groups[item.module].push(item);
    return groups;
  }, []);

  const doneToday = useMemo<DaySatisfaction>(() => {
    const entries = MODULES.map((m) => [
      m,
      byModule[m].every((item) => checked[item.id] === true),
    ]);
    return Object.fromEntries(entries) as DaySatisfaction;
  }, [byModule, checked]);

  const overallToday = isOverallSatisfied(doneToday);

  // Base streaks run through yesterday; completing a module today bumps its
  // number live — that bump is the §10 celebration moment.
  const displayStreaks: StreakSummary = {
    style: mockBaseStreaks.style + (doneToday.style ? 1 : 0),
    skin: mockBaseStreaks.skin + (doneToday.skin ? 1 : 0),
    fitness: mockBaseStreaks.fitness + (doneToday.fitness ? 1 : 0),
    nutrition: mockBaseStreaks.nutrition + (doneToday.nutrition ? 1 : 0),
    overall: mockBaseStreaks.overall + (overallToday ? 1 : 0),
  };

  const wasComplete = useRef(false);
  useEffect(() => {
    if (overallToday && !wasComplete.current) successHaptic();
    wasComplete.current = overallToday;
  }, [overallToday]);

  const days: WeekDay[] = [
    ...mockPastDays(today),
    { date: today, satisfaction: doneToday },
  ];

  const doneCount = mockChecklist.filter((i) => checked[i.id]).length;

  return (
    <>
      <ScreenHeader
        eyebrow={formatHeaderDate(today)}
        title="Today"
        trailing={
          <Link
            href="/settings"
            aria-label="Settings"
            className="-mr-1.5 flex size-11 items-center justify-center rounded-full text-label-2"
          >
            <GearIcon size={22} />
          </Link>
        }
      />

      <GlowHero streaks={displayStreaks} complete={overallToday} />

      <div className="mt-4">
        <WeekStrip days={days} todayIso={today} />
      </div>

      <div className="mt-9 flex items-baseline justify-between px-1">
        <h2 className="font-display text-title3 font-semibold">Today’s list</h2>
        <span className="text-caption tabular-nums text-label-2">
          {doneCount} of {mockChecklist.length}
        </span>
      </div>

      {MODULES.map((m) => (
        <section key={m} className="mt-5">
          <div className="mb-2.5 flex items-center justify-between px-1">
            <div className="flex items-center gap-2">
              <span
                className="size-[7px] rounded-full"
                style={{ backgroundColor: MODULE_COLOR[m] }}
              />
              <h3 className="text-caption2 font-semibold uppercase tracking-[0.08em] text-label-2">
                {MODULE_LABEL[m]}
              </h3>
            </div>
            <StreakBadge count={displayStreaks[m]} color={MODULE_COLOR[m]} />
          </div>
          <Card className="divide-y">
            {byModule[m].map((item) => (
              <CheckItem
                key={item.id}
                title={item.title}
                detail={item.detail}
                color={MODULE_COLOR[m]}
                checked={checked[item.id] === true}
                onToggle={() => toggle(item.id)}
              />
            ))}
          </Card>
        </section>
      ))}

      <p className="mt-10 text-center text-caption text-label-3">
        Preview build on mock data — Supabase wiring lands in phase 3.
      </p>
    </>
  );
}
