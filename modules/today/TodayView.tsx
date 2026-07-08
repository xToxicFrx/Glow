"use client";

import Link from "next/link";
import { useEffect, useMemo, useRef, useTransition } from "react";
import { ScreenHeader } from "@/components/ScreenHeader";
import { CheckItem } from "@/components/CheckItem";
import { WeekStrip } from "@/components/WeekStrip";
import { StreakBadge } from "@/components/StreakBadge";
import { Card } from "@/components/ui/Card";
import {
  CameraIcon,
  ChevronRightIcon,
  GearIcon,
  PlusIcon,
  SparkleIcon,
} from "@/components/icons";
import { GlowHero } from "@/modules/today/GlowHero";
import { DailyReadCard } from "@/modules/insights/DailyReadCard";
import { PlanGenerator } from "@/modules/plan/PlanGenerator";
import {
  toggleHabit,
  toggleSessionMobility,
  toggleSkinRoutine,
} from "@/modules/today/actions";
import { useChecklist } from "@/stores/checklist";
import { formatHeaderDate, todayISO } from "@/lib/dates";
import { successHaptic } from "@/lib/haptics";
import { MODULE_COLOR } from "@/lib/theme";
import { cn } from "@/lib/cn";
import {
  MODULE_LABEL,
  MODULES,
  type DaySatisfaction,
  type ModuleId,
  type StreakSummary,
  type TodayCheckItem,
  type TodayData,
  type TodayItem,
  type TodayLinkItem,
  type WeekDay,
} from "@/lib/types/domain";

function isCheck(item: TodayItem): item is TodayCheckItem {
  return item.kind === "check";
}

function moduleSatisfied(
  module: ModuleId,
  items: TodayItem[],
  checked: Record<string, boolean>,
): boolean {
  const mine = items.filter((i) => i.module === module);
  const checks = mine.filter(isCheck);
  const countingLinks = mine.filter(
    (i): i is TodayLinkItem => i.kind === "link" && i.counts,
  );
  // An empty routine/habit list can't be "done"; empty fitness/style can
  // (rest day, fit not required) — docs/PROPOSAL.md §3.
  if ((module === "skin" || module === "nutrition") && checks.length === 0) {
    return false;
  }
  return (
    checks.every((c) => checked[c.id] === true) &&
    countingLinks.every((l) => l.done)
  );
}

function LinkItemRow({ item, color }: { item: TodayLinkItem; color: string }) {
  const Icon = item.module === "style" ? CameraIcon : PlusIcon;
  return (
    <Link href={item.href} className="flex w-full items-center gap-3.5 px-4 py-3">
      <span className="relative flex size-[26px] shrink-0 items-center justify-center rounded-full border-[1.5px] border-label-4">
        {item.done ? (
          <>
            <span
              className="absolute -inset-[1.5px] rounded-full"
              style={{ backgroundColor: color }}
            />
            <svg viewBox="0 0 24 24" className="absolute inset-0 size-full p-[5px]" fill="none">
              <path
                d="M4.5 12.8l4.7 4.7L19.5 6.8"
                stroke="rgba(0,0,0,0.82)"
                strokeWidth={3}
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </svg>
          </>
        ) : (
          <Icon size={14} className="text-label-3" />
        )}
      </span>
      <span className="min-w-0 flex-1">
        <span
          className={cn(
            "block truncate text-body",
            item.done ? "text-label-3" : "text-label",
          )}
        >
          {item.title}
        </span>
        {item.detail ? (
          <span
            className={cn(
              "mt-0.5 block truncate text-caption",
              item.done ? "text-label-4" : "text-label-2",
            )}
          >
            {item.detail}
          </span>
        ) : null}
      </span>
      <ChevronRightIcon size={17} className="shrink-0 text-label-3" />
    </Link>
  );
}

export function TodayView({ data }: { data: TodayData }) {
  const checked = useChecklist((s) => s.checked);
  const toggle = useChecklist((s) => s.toggle);
  const [, startTransition] = useTransition();
  const pendingWrites = useRef(0);

  useEffect(() => {
    if (data.live) {
      // Server truth wins — unless a toggle is still in flight.
      if (pendingWrites.current > 0) return;
      const initial = Object.fromEntries(
        data.items.filter(isCheck).map((i) => [i.id, i.checked]),
      );
      useChecklist.getState().hydrate(data.date, initial);
    } else {
      void useChecklist.persist.rehydrate();
      useChecklist.getState().ensureToday();
    }
  }, [data]);

  const doneToday = useMemo<DaySatisfaction>(() => {
    const entries = MODULES.map((m) => [
      m,
      moduleSatisfied(m, data.items, checked),
    ]);
    return Object.fromEntries(entries) as DaySatisfaction;
  }, [data.items, checked]);

  const overallToday = MODULES.every((m) => doneToday[m]);

  const displayStreaks: StreakSummary = {
    style: data.baseStreaks.style + (doneToday.style ? 1 : 0),
    skin: data.baseStreaks.skin + (doneToday.skin ? 1 : 0),
    fitness: data.baseStreaks.fitness + (doneToday.fitness ? 1 : 0),
    nutrition: data.baseStreaks.nutrition + (doneToday.nutrition ? 1 : 0),
    overall: data.baseStreaks.overall + (overallToday ? 1 : 0),
  };

  const wasComplete = useRef(false);
  useEffect(() => {
    if (overallToday && !wasComplete.current) successHaptic();
    wasComplete.current = overallToday;
  }, [overallToday]);

  function onToggle(item: TodayCheckItem) {
    const next = !(checked[item.id] === true);
    toggle(item.id);
    if (!data.live) return;

    const date = todayISO();
    pendingWrites.current += 1;
    startTransition(async () => {
      const result =
        item.target === "session_mobility"
          ? await toggleSessionMobility({ sessionId: item.id, done: next, date })
          : item.module === "skin"
            ? await toggleSkinRoutine({
                date,
                timeOfDay: item.id.endsWith("AM") ? "AM" : "PM",
                checked: next,
              })
            : await toggleHabit({ date, habitId: item.id, checked: next });
      pendingWrites.current -= 1;
      if (!result.ok) toggle(item.id);
    });
  }

  const days: WeekDay[] = [
    ...data.pastDays,
    { date: data.date, satisfaction: doneToday },
  ];

  const countable = data.items.filter(
    (i) => isCheck(i) || (i.kind === "link" && i.counts),
  );
  const doneCount = countable.filter((i) =>
    isCheck(i) ? checked[i.id] === true : i.done,
  ).length;

  return (
    <>
      <ScreenHeader
        eyebrow={formatHeaderDate(data.date)}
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
        <WeekStrip days={days} todayIso={data.date} />
      </div>

      {data.live ? (
        <div className="mt-4">
          <DailyReadCard />
        </div>
      ) : null}

      <Link
        href="/insights"
        className="mt-4 flex items-center gap-3 rounded-2xl bg-surface px-4 py-3.5"
      >
        <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-surface-2">
          <SparkleIcon size={17} className="text-glow" />
        </span>
        <span className="flex-1">
          <span className="block text-body">Insights</span>
          <span className="block text-caption text-label-2">
            Patterns and trends from your own data
          </span>
        </span>
        <ChevronRightIcon size={17} className="text-label-3" />
      </Link>

      {data.live ? (
        <div className="mt-3">
          <PlanGenerator />
        </div>
      ) : null}

      <div className="mt-9 flex items-baseline justify-between px-1">
        <h2 className="font-display text-title3 font-semibold">Today’s list</h2>
        <span className="text-caption tabular-nums text-label-2">
          {doneCount} of {countable.length}
        </span>
      </div>

      {MODULES.map((m) => {
        const items = data.items.filter((i) => i.module === m);
        if (items.length === 0) return null;
        return (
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
              {items.map((item) =>
                isCheck(item) ? (
                  <CheckItem
                    key={item.id}
                    title={item.title}
                    detail={item.detail}
                    color={MODULE_COLOR[m]}
                    checked={checked[item.id] === true}
                    onToggle={() => onToggle(item)}
                  />
                ) : (
                  <LinkItemRow key={item.id} item={item} color={MODULE_COLOR[m]} />
                ),
              )}
            </Card>
          </section>
        );
      })}

      {!data.live ? (
        <p className="mt-10 text-center text-caption text-label-3">
          Preview build on mock data — connect Supabase to make it real.
        </p>
      ) : null}
    </>
  );
}
