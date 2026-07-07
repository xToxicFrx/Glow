import { Card } from "@/components/ui/Card";
import { SoonPill } from "@/components/ui/ListRow";
import { PlusIcon } from "@/components/icons";
import { MODULE_COLOR } from "@/lib/theme";

const MOCK_GOALS = [
  { name: "Muscle-up", stage: 2, total: 4, note: "High pull-ups, chest to bar" },
  { name: "Front lever", stage: 1, total: 5, note: "Tuck holds, 3 × 10 s" },
];

function StageDots({ stage, total }: { stage: number; total: number }) {
  return (
    <span className="flex items-center gap-1.5">
      {Array.from({ length: total }, (_, i) => (
        <span
          key={i}
          className="size-2 rounded-full"
          style={{
            backgroundColor:
              i < stage ? MODULE_COLOR.fitness : "var(--surface-3)",
          }}
        />
      ))}
    </span>
  );
}

export function FitnessPreview() {
  return (
    <>
      <Card>
        <div className="flex items-center gap-3 px-4 py-4 opacity-45">
          <span className="flex size-9 items-center justify-center rounded-full bg-surface-2">
            <PlusIcon size={19} className="text-module-fitness" />
          </span>
          <div className="flex-1">
            <p className="text-body">Log a session</p>
            <p className="mt-0.5 text-caption text-label-2">
              Activity · duration · note, then check your stretch
            </p>
          </div>
          <SoonPill />
        </div>
      </Card>

      <div className="mb-2.5 mt-7 px-1">
        <h2 className="text-caption2 font-semibold uppercase tracking-[0.08em] text-label-2">
          Skill goals
        </h2>
      </div>
      <Card className="divide-y">
        {MOCK_GOALS.map((goal) => (
          <div key={goal.name} className="px-4 py-3.5">
            <div className="flex items-center justify-between">
              <p className="text-body">{goal.name}</p>
              <StageDots stage={goal.stage} total={goal.total} />
            </div>
            <p className="mt-1 text-caption text-label-2">
              Stage {goal.stage} of {goal.total} — {goal.note}
            </p>
          </div>
        ))}
      </Card>
      <p className="mt-3 px-1 text-caption text-label-3">
        A log, not a coach — no targets beyond what you set.
      </p>
    </>
  );
}
