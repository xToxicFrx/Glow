import { Card } from "@/components/ui/Card";
import { SoonPill } from "@/components/ui/ListRow";

const MOCK_HABITS = [
  "Protein at each meal",
  "Hydrated",
  "Ate before training",
  "Fruit or veg today",
];

const MOCK_MACROS = [
  { label: "Calories", value: "2,150", unit: "kcal" },
  { label: "Protein", value: "148", unit: "g" },
  { label: "Carbs", value: "210", unit: "g" },
  { label: "Fat", value: "72", unit: "g" },
];

export function NutritionPreview() {
  return (
    <>
      <Card className="p-4">
        <h3 className="mb-3 text-headline font-semibold">Today’s nutrition</h3>
        <div className="grid grid-cols-2 gap-3">
          {MOCK_MACROS.map((m) => (
            <div key={m.label} className="rounded-lg bg-surface-2 px-3 py-2">
              <p className="text-caption2 font-semibold uppercase tracking-wide text-label-3">
                {m.label}
              </p>
              <p className="mt-0.5 text-body tabular-nums">
                {m.value}
                <span className="ml-1 text-caption text-label-3">{m.unit}</span>
              </p>
            </div>
          ))}
        </div>
      </Card>

      <div className="mb-2.5 mt-7 flex items-center justify-between px-1">
        <h2 className="text-caption2 font-semibold uppercase tracking-[0.08em] text-label-2">
          Daily habits
        </h2>
        <SoonPill label="Customizable" />
      </div>
      <Card className="divide-y">
        {MOCK_HABITS.map((habit) => (
          <div key={habit} className="flex items-center gap-3.5 px-4 py-3">
            <span className="size-[26px] shrink-0 rounded-full border-[1.5px] border-label-4" />
            <span className="text-body">{habit}</span>
          </div>
        ))}
      </Card>

      <p className="mt-7 text-center text-caption text-label-3">
        Habits and numbers, together — track whichever helps you.
      </p>
    </>
  );
}
