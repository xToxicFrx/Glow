"use client";

import { useState, useTransition } from "react";
import { Card } from "@/components/ui/Card";
import { CheckItem } from "@/components/CheckItem";
import { DeleteButton } from "@/components/ui/DeleteButton";
import { PlusIcon } from "@/components/icons";
import { addSession, deleteSession } from "@/modules/fitness/actions";
import { SessionSets } from "@/modules/fitness/SessionSets";
import { toggleSessionMobility } from "@/modules/today/actions";
import { relativeDayLabel, todayISO } from "@/lib/dates";
import { MODULE_COLOR } from "@/lib/theme";
import type { FitnessSession } from "@/modules/fitness/queries";
import { cn } from "@/lib/cn";

const ACTIVITY_PRESETS = ["Climbing", "Calisthenics", "Gym", "Run", "Swim", "Mobility"];

export function SessionsSection({ sessions }: { sessions: FitnessSession[] }) {
  const [adding, setAdding] = useState(false);
  const [activity, setActivity] = useState("");
  const [duration, setDuration] = useState("");
  const [sessionDate, setSessionDate] = useState(todayISO());
  const [notes, setNotes] = useState("");
  const [busy, startTransition] = useTransition();

  function submit() {
    const name = activity.trim();
    if (!name) return;
    const minutes = duration.trim() === "" ? null : Number.parseInt(duration, 10);
    startTransition(async () => {
      const result = await addSession({
        date: todayISO(),
        sessionDate,
        activity: name,
        durationMinutes: Number.isNaN(minutes) ? null : minutes,
        notes,
      });
      if (result.ok) {
        setActivity("");
        setDuration("");
        setNotes("");
        setSessionDate(todayISO());
        setAdding(false);
      }
    });
  }

  const byDate = new Map<string, FitnessSession[]>();
  for (const s of sessions) {
    const list = byDate.get(s.date) ?? [];
    list.push(s);
    byDate.set(s.date, list);
  }

  return (
    <>
      <Card>
        {!adding ? (
          <button
            type="button"
            onClick={() => setAdding(true)}
            className="flex w-full items-center gap-3 px-4 py-4 text-left"
          >
            <span className="flex size-9 items-center justify-center rounded-full bg-surface-2">
              <PlusIcon size={19} className="text-module-fitness" />
            </span>
            <span className="flex-1">
              <span className="block text-body">Log a session</span>
              <span className="mt-0.5 block text-caption text-label-2">
                Activity · duration · note
              </span>
            </span>
          </button>
        ) : (
          <div className="space-y-3 px-4 py-4">
            <input
              value={activity}
              onChange={(e) => setActivity(e.target.value)}
              placeholder="Activity"
              list="activity-presets"
              className="w-full bg-transparent text-body text-label placeholder:text-label-3 focus:outline-none"
            />
            <datalist id="activity-presets">
              {ACTIVITY_PRESETS.map((a) => (
                <option key={a} value={a} />
              ))}
            </datalist>
            <div className="flex flex-wrap gap-1.5">
              {ACTIVITY_PRESETS.map((a) => (
                <button
                  key={a}
                  type="button"
                  onClick={() => setActivity(a)}
                  className={cn(
                    "rounded-full px-3 py-1 text-caption font-medium",
                    activity === a
                      ? "bg-module-fitness text-black"
                      : "bg-surface-2 text-label-2",
                  )}
                >
                  {a}
                </button>
              ))}
            </div>
            <div className="flex items-center gap-3">
              <input
                value={duration}
                onChange={(e) => setDuration(e.target.value.replace(/\D/g, ""))}
                placeholder="Minutes"
                inputMode="numeric"
                className="w-24 rounded-lg bg-surface-2 px-3 py-1.5 text-caption text-label placeholder:text-label-3 focus:outline-none"
              />
              <input
                type="date"
                value={sessionDate}
                onChange={(e) => setSessionDate(e.target.value)}
                className="flex-1 rounded-lg bg-surface-2 px-3 py-1.5 text-caption text-label focus:outline-none"
              />
            </div>
            <input
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Note (optional)"
              className="w-full bg-transparent text-caption text-label placeholder:text-label-3 focus:outline-none"
            />
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => setAdding(false)}
                className="flex-1 rounded-xl bg-surface-2 py-2.5 text-body text-label-2"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={busy || activity.trim().length === 0}
                onClick={submit}
                className="flex-1 rounded-xl py-2.5 text-body font-semibold text-black disabled:opacity-40"
                style={{ backgroundColor: MODULE_COLOR.fitness }}
              >
                Save
              </button>
            </div>
          </div>
        )}
      </Card>

      {[...byDate.entries()].map(([date, daySessions]) => (
        <section key={date}>
          <h2 className="mb-2 mt-6 px-1 text-caption2 font-semibold uppercase tracking-[0.08em] text-label-2">
            {relativeDayLabel(date)}
          </h2>
          <Card className="divide-y">
            {daySessions.map((s) => (
              <div key={s.id} className="px-4 py-3">
                <div className="flex items-center gap-3">
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-body">{s.activity ?? "Session"}</p>
                    <p className="mt-0.5 truncate text-caption text-label-2">
                      {[
                        s.durationMinutes ? `${s.durationMinutes} min` : null,
                        s.notes,
                      ]
                        .filter(Boolean)
                        .join(" · ") || "—"}
                    </p>
                  </div>
                  <DeleteButton
                    onConfirm={() =>
                      startTransition(async () => {
                        await deleteSession({ date: todayISO(), id: s.id });
                      })
                    }
                  />
                </div>
                <div className="-mx-4 mt-1 border-t">
                  <CheckItem
                    title="Stretched after"
                    color={MODULE_COLOR.fitness}
                    checked={s.mobilityDone}
                    onToggle={() =>
                      startTransition(async () => {
                        await toggleSessionMobility({
                          sessionId: s.id,
                          done: !s.mobilityDone,
                          date: todayISO(),
                        });
                      })
                    }
                  />
                </div>
                <SessionSets sessionId={s.id} sets={s.sets} />
              </div>
            ))}
          </Card>
        </section>
      ))}

      {sessions.length === 0 ? (
        <p className="mt-4 px-1 text-caption text-label-3">
          No sessions in the last 30 days — log the next one right after training.
        </p>
      ) : null}
    </>
  );
}
