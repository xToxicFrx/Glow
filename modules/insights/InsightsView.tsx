import { Card } from "@/components/ui/Card";
import { LineChart, CHART_BLUE, CHART_ORANGE, CHART_YELLOW } from "@/components/charts/LineChart";
import { WeekdayBars } from "@/components/charts/WeekdayBars";
import { MODULE_COLOR } from "@/lib/theme";
import { MODULE_LABEL, MODULES } from "@/lib/types/domain";
import type { loadInsightsData } from "@/modules/insights/queries";

type InsightsData = Awaited<ReturnType<typeof loadInsightsData>>;

export function InsightsView({ data }: { data: InsightsData }) {
  const hasMacros =
    data.macros.protein.some((v) => v !== null) ||
    data.macros.carbs.some((v) => v !== null) ||
    data.macros.fat.some((v) => v !== null);

  return (
    <>
      {data.sampleSize < 14 ? (
        <Card className="p-4">
          <p className="text-body">Still gathering your patterns.</p>
          <p className="mt-1 text-caption text-label-2">
            Weekly patterns need about two weeks of history before they mean
            anything — keep logging and check back.
          </p>
        </Card>
      ) : null}

      {data.flags.length > 0 ? (
        <div className="space-y-2">
          {data.flags.map((f) => (
            <Card key={f.module} className="flex items-center gap-3 px-4 py-3">
              <span
                className="size-[7px] shrink-0 rounded-full"
                style={{ backgroundColor: MODULE_COLOR[f.module] }}
              />
              <p className="text-caption text-label-2">
                <span className="text-label">{f.label}</span> tends to slip on{" "}
                <span className="text-label">{f.weekdayName}s</span> —{" "}
                {Math.round(f.rate * 100)}% completion. Just a pattern, not a
                problem to fix.
              </p>
            </Card>
          ))}
        </div>
      ) : null}

      <h2 className="mb-2.5 mt-7 px-1 text-caption2 font-semibold uppercase tracking-[0.08em] text-label-2">
        Weekly pattern
      </h2>
      <div className="grid grid-cols-2 gap-3">
        {MODULES.map((m) => (
          <Card key={m} className="p-3.5">
            <p className="mb-2 text-caption font-medium text-label-2">
              {MODULE_LABEL[m]}
            </p>
            <WeekdayBars color={MODULE_COLOR[m]} values={data.weekdayByModule[m]} />
          </Card>
        ))}
      </div>

      <h2 className="mb-2.5 mt-7 px-1 text-caption2 font-semibold uppercase tracking-[0.08em] text-label-2">
        Weight
      </h2>
      <Card className="p-4">
        <LineChart
          points={data.axisLabels}
          series={[{ label: "Weight", color: CHART_BLUE, values: data.weight }]}
          unit="kg"
        />
      </Card>

      <h2 className="mb-2.5 mt-7 px-1 text-caption2 font-semibold uppercase tracking-[0.08em] text-label-2">
        Calories
      </h2>
      <Card className="p-4">
        <LineChart
          points={data.axisLabels}
          series={[{ label: "Calories", color: CHART_BLUE, values: data.calories }]}
          unit=""
        />
      </Card>

      {hasMacros ? (
        <>
          <h2 className="mb-2.5 mt-7 px-1 text-caption2 font-semibold uppercase tracking-[0.08em] text-label-2">
            Macros
          </h2>
          <Card className="p-4">
            <LineChart
              points={data.axisLabels}
              series={[
                { label: "Protein", color: CHART_BLUE, values: data.macros.protein },
                { label: "Carbs", color: CHART_YELLOW, values: data.macros.carbs },
                { label: "Fat", color: CHART_ORANGE, values: data.macros.fat },
              ]}
              unit="g"
            />
          </Card>
        </>
      ) : null}

      {data.exerciseTrend ? (
        <>
          <h2 className="mb-2.5 mt-7 px-1 text-caption2 font-semibold uppercase tracking-[0.08em] text-label-2">
            {data.exerciseTrend.exerciseName}
          </h2>
          <Card className="p-4">
            <LineChart
              points={data.axisLabels}
              series={[
                {
                  label: data.exerciseTrend.exerciseName,
                  color: CHART_BLUE,
                  values: data.exerciseTrend.values,
                },
              ]}
              unit="kg"
            />
          </Card>
          <p className="mt-2 px-1 text-caption text-label-3">
            Your most-logged lift — best weight per session.
          </p>
        </>
      ) : null}

      <p className="mt-8 text-center text-caption text-label-3">
        Patterns from your own data — nothing here is a judgment.
      </p>
    </>
  );
}
