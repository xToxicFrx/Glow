import { Card } from "@/components/ui/Card";
import { relativeDayLabel } from "@/lib/dates";
import { MODULE_COLOR, GLOW } from "@/lib/theme";
import type { DailyReadModule } from "@/lib/dailyRead";
import type { DailyReadEntry } from "@/modules/insights/dailyReadHistory";

function dotColor(module: DailyReadModule): string {
  return module === "overall" ? GLOW : MODULE_COLOR[module];
}

/** A scannable log of past daily reads — headline + observations per day. */
export function RecentReads({
  reads,
  todayIso,
}: {
  reads: DailyReadEntry[];
  todayIso: string;
}) {
  if (reads.length === 0) return null;

  return (
    <section>
      <h2 className="mb-2.5 px-1 text-caption2 font-semibold uppercase tracking-[0.08em] text-label-2">
        Recent reads
      </h2>
      <div className="space-y-3">
        {reads.map((r) => (
          <Card key={r.date} className="p-4">
            <p className="text-caption2 font-semibold uppercase tracking-[0.08em] text-label-3">
              {relativeDayLabel(r.date, todayIso)}
            </p>
            <p className="mt-1 text-body font-medium text-label">
              {r.content.headline}
            </p>
            <ul className="mt-2 space-y-1.5">
              {r.content.observations.map((o, i) => (
                <li key={i} className="flex gap-2.5">
                  <span
                    className="mt-[7px] size-[7px] shrink-0 rounded-full"
                    style={{ backgroundColor: dotColor(o.module) }}
                  />
                  <span className="text-caption leading-relaxed text-label-2">
                    {o.text}
                  </span>
                </li>
              ))}
            </ul>
          </Card>
        ))}
      </div>
    </section>
  );
}
