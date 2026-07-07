import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { ScreenHeader } from "@/components/ScreenHeader";
import { Card } from "@/components/ui/Card";
import { MoonIcon, SunIcon } from "@/components/icons";
import { SkinPreview } from "@/modules/skin/SkinPreview";
import { ProductsSection } from "@/modules/skin/ProductsSection";
import { loadSkinData, type SkinStep } from "@/modules/skin/queries";
import { isSupabaseConfigured } from "@/lib/supabase/env";
import { createServerSupabase } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Skin" };

function RoutineCard({
  icon,
  title,
  steps,
}: {
  icon: React.ReactNode;
  title: string;
  steps: SkinStep[];
}) {
  return (
    <Card className="p-4">
      <div className="mb-3 flex items-center gap-2">
        <span className="text-module-skin">{icon}</span>
        <h3 className="flex-1 text-headline font-semibold">{title}</h3>
        <Link href="/settings/skin" className="text-caption font-medium text-blue">
          Edit
        </Link>
      </div>
      {steps.length === 0 ? (
        <p className="text-caption text-label-3">No steps yet — tap Edit.</p>
      ) : (
        <ol className="space-y-2.5">
          {steps.map((step, i) => (
            <li key={step.id} className="flex items-baseline gap-3">
              <span className="w-5 text-caption tabular-nums text-label-3">
                {String(i + 1).padStart(2, "0")}
              </span>
              <span className="text-body">{step.name}</span>
            </li>
          ))}
        </ol>
      )}
    </Card>
  );
}

export default async function SkinPage() {
  const header = (
    <ScreenHeader
      eyebrow="Morning & night"
      eyebrowClassName="text-module-skin"
      title="Skin"
    />
  );

  if (!isSupabaseConfigured) {
    return (
      <>
        {header}
        <SkinPreview />
      </>
    );
  }

  const supabase = createServerSupabase();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/login");

  const { amSteps, pmSteps, products } = await loadSkinData(supabase, user.id);

  return (
    <>
      {header}
      <div className="space-y-4">
        <RoutineCard icon={<SunIcon size={19} />} title="AM routine" steps={amSteps} />
        <RoutineCard icon={<MoonIcon size={19} />} title="PM routine" steps={pmSteps} />
      </div>
      <ProductsSection products={products} />
    </>
  );
}
