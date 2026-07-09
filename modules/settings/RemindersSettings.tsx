"use client";

import { useState, useTransition } from "react";
import { Card } from "@/components/ui/Card";
import { Switch } from "@/components/ui/Switch";
import { setEveningReminder } from "@/modules/settings/actions";
import { scheduleEveningReminder, cancelEveningReminder } from "@/lib/reminders";

export type ReminderPref = { enabled: boolean; time: string };

export function RemindersSettings({ initial }: { initial: ReminderPref }) {
  const [enabled, setEnabled] = useState(initial.enabled);
  const [time, setTime] = useState(initial.time);
  const [busy, startTransition] = useTransition();

  function persist(nextEnabled: boolean, nextTime: string) {
    startTransition(async () => {
      const res = await setEveningReminder({ enabled: nextEnabled, time: nextTime });
      if (!res.ok) {
        setEnabled(initial.enabled);
        setTime(initial.time);
        return;
      }
      // Device-side scheduling — a no-op on web, a real local notification on
      // iOS/Android.
      if (nextEnabled) await scheduleEveningReminder(nextTime);
      else await cancelEveningReminder();
    });
  }

  return (
    <>
      <Card>
        <div className="flex items-center gap-3 px-4 py-3.5">
          <div className="flex-1">
            <p className="text-body">Evening reminder</p>
            <p className="mt-0.5 text-caption text-label-2">
              A gentle nudge to close out your day
            </p>
          </div>
          <Switch
            checked={enabled}
            disabled={busy}
            label="Evening reminder"
            onChange={(next) => {
              setEnabled(next);
              persist(next, time);
            }}
          />
        </div>

        {enabled ? (
          <div className="flex items-center justify-between gap-3 border-t px-4 py-3.5">
            <p className="text-body">Time</p>
            <input
              type="time"
              value={time}
              disabled={busy}
              onChange={(e) => {
                const next = e.target.value || "21:00";
                setTime(next);
                persist(true, next);
              }}
              className="rounded-lg bg-surface-2 px-3 py-1.5 text-body tabular-nums text-label focus:outline-none"
            />
          </div>
        ) : null}
      </Card>

      <p className="mt-2 px-1 text-caption text-label-3">
        On-device only — the reminder is scheduled on your phone, never sent from
        a server. Nothing about your day leaves the device.
      </p>
    </>
  );
}
