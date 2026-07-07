import { Card } from "@/components/ui/Card";
import { ListRow, SoonPill } from "@/components/ui/ListRow";
import { MoonIcon, SunIcon } from "@/components/icons";

const AM_STEPS = ["Cleanser", "Vitamin C", "Moisturizer", "SPF"];
const PM_STEPS = ["Cleanser", "Retinal", "Moisturizer"];

function RoutineCard({
  icon,
  title,
  steps,
}: {
  icon: React.ReactNode;
  title: string;
  steps: string[];
}) {
  return (
    <Card className="p-4">
      <div className="mb-3 flex items-center gap-2">
        <span className="text-module-skin">{icon}</span>
        <h3 className="flex-1 text-headline font-semibold">{title}</h3>
        <SoonPill label="Editable in phase 3" />
      </div>
      <ol className="space-y-2.5">
        {steps.map((step, i) => (
          <li key={step} className="flex items-baseline gap-3">
            <span className="w-5 text-caption tabular-nums text-label-3">
              {String(i + 1).padStart(2, "0")}
            </span>
            <span className="text-body">{step}</span>
          </li>
        ))}
      </ol>
    </Card>
  );
}

export function SkinPreview() {
  return (
    <div className="space-y-4">
      <RoutineCard icon={<SunIcon size={19} />} title="AM routine" steps={AM_STEPS} />
      <RoutineCard icon={<MoonIcon size={19} />} title="PM routine" steps={PM_STEPS} />
      <Card>
        <ListRow
          title="Products"
          detail="Name, category, date started"
          trailing={<SoonPill />}
          disabled
        />
      </Card>
    </div>
  );
}
