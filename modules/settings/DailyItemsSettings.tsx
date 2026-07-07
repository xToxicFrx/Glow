"use client";

import { useState, useTransition } from "react";
import { Card } from "@/components/ui/Card";
import { Switch } from "@/components/ui/Switch";
import { setFitRequired } from "@/modules/settings/actions";
import { todayISO } from "@/lib/dates";

export function DailyItemsSettings({ fitRequired }: { fitRequired: boolean }) {
  const [value, setValue] = useState(fitRequired);
  const [busy, startTransition] = useTransition();

  return (
    <Card>
      <div className="flex items-center gap-3 px-4 py-3.5">
        <div className="flex-1">
          <p className="text-body">Fit of the day</p>
          <p className="mt-0.5 text-caption text-label-2">
            Count a daily fit photo toward the Style streak
          </p>
        </div>
        <Switch
          checked={value}
          disabled={busy}
          label="Fit of the day"
          onChange={(next) => {
            setValue(next);
            startTransition(async () => {
              const result = await setFitRequired({
                date: todayISO(),
                required: next,
              });
              if (!result.ok) setValue(!next);
            });
          }}
        />
      </div>
    </Card>
  );
}
