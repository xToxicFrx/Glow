import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { ScreenHeader } from "@/components/ScreenHeader";
import { Card } from "@/components/ui/Card";
import { ChevronLeftIcon } from "@/components/icons";
import { RoutineEditor } from "@/modules/skin/RoutineEditor";
import { loadSkinData } from "@/modules/skin/queries";
import { isSupabaseConfigured } from "@/lib/supabase/env";
import { createServerSupabase } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Skincare routine" };

export default async function SkinSettingsPage() {
  if (!isSupabaseConfigured) redirect("/settings");

  const supabase = createServerSupabase();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/login");

  const { amSteps, pmSteps } = await loadSkinData(supabase, user.id);

  return (
    <>
      <Link
        href="/settings"
        className="-ml-2 mt-2 inline-flex items-center gap-0.5 text-body text-blue"
      >
        <ChevronLeftIcon size={20} />
        Settings
      </Link>

      <ScreenHeader
        eyebrow="Ordered steps, AM & PM"
        eyebrowClassName="text-module-skin"
        title="Skincare routine"
      />

      <h2 className="mb-2.5 px-1 text-caption2 font-semibold uppercase tracking-[0.08em] text-label-2">
        AM
      </h2>
      <Card>
        <RoutineEditor
          timeOfDay="AM"
          items={amSteps.map((s) => ({ id: s.id, name: s.name }))}
        />
      </Card>

      <h2 className="mb-2.5 mt-7 px-1 text-caption2 font-semibold uppercase tracking-[0.08em] text-label-2">
        PM
      </h2>
      <Card>
        <RoutineEditor
          timeOfDay="PM"
          items={pmSteps.map((s) => ({ id: s.id, name: s.name }))}
        />
      </Card>

      <p className="mt-4 px-1 text-caption text-label-3">
        Removing a step keeps past days intact — history is never rewritten.
      </p>
    </>
  );
}
