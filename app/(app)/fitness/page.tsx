import type { Metadata } from "next";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { ScreenHeader } from "@/components/ScreenHeader";
import { FitnessPreview } from "@/modules/fitness/FitnessPreview";
import { SessionsSection } from "@/modules/fitness/SessionsSection";
import { GoalsSection } from "@/modules/fitness/GoalsSection";
import { loadFitnessData } from "@/modules/fitness/queries";
import { isSupabaseConfigured } from "@/lib/supabase/env";
import { createServerSupabase } from "@/lib/supabase/server";
import { todayInTimeZone } from "@/lib/dates";

export const metadata: Metadata = { title: "Fitness" };

export default async function FitnessPage() {
  const header = (
    <ScreenHeader
      eyebrow="Train, then stretch"
      eyebrowClassName="text-module-fitness"
      title="Fitness"
    />
  );

  if (!isSupabaseConfigured) {
    return (
      <>
        {header}
        <FitnessPreview />
      </>
    );
  }

  const supabase = createServerSupabase();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/login");

  const todayIso = todayInTimeZone(cookies().get("glow-tz")?.value);
  const { sessions, goals } = await loadFitnessData(supabase, user.id, todayIso);

  return (
    <>
      {header}
      <SessionsSection sessions={sessions} />
      <GoalsSection goals={goals} />
    </>
  );
}
