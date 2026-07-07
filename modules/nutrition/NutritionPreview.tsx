import { Card } from "@/components/ui/Card";
import { SoonPill } from "@/components/ui/ListRow";

const MOCK_HABITS = [
  "Protein at each meal",
  "Hydrated",
  "Ate before training",
  "Fruit or veg today",
];

export function NutritionPreview() {
  return (
    <>
      <div className="mb-2.5 flex items-center justify-between px-1">
        <h2 className="text-caption2 font-semibold uppercase tracking-[0.08em] text-label-2">
          Daily habits
        </h2>
        <SoonPill label="Customizable in phase 3" />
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
        Habit checkboxes only — no calories, no weight, no numbers.
        <br />
        By design, permanently.
      </p>
    </>
  );
}
