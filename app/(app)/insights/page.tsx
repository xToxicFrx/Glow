import type { Metadata } from "next";
import Link from "next/link";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { ScreenHeader } from "@/components/ScreenHeader";
import { ChevronLeftIcon } from "@/components/icons";
import { InsightsView } from "@/modules/insights/InsightsView";
import { loadInsightsData } from "@/modules/insights/queries";
import { isSupabaseConfigured } from "@/lib/supabase/env";
import { createServerSupabase } from "@/lib/supabase/server";
import { todayInTimeZone } from "@/lib/dates";

export const metadata: Metadata = { title: "Insights" };

export default async function InsightsPage() {
  const back = (
    <Link
      href="/today"
      className="-ml-2 mt-2 inline-flex items-center gap-0.5 text-body text-blue"
    >
      <ChevronLeftIcon size={20} />
      Today
    </Link>
  );

  if (!isSupabaseConfigured) {
    return (
      <>
        {back}
        <ScreenHeader eyebrow="Patterns in your data" title="Insights" />
        <p className="px-1 text-caption text-label-3">
          Connect Supabase to see real patterns from your own logged history.
        </p>
      </>
    );
  }

  const supabase = createServerSupabase();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/login");

  const todayIso = todayInTimeZone(cookies().get("glow-tz")?.value);
  const data = await loadInsightsData(supabase, user.id, todayIso);

  return (
    <>
      {back}
      <ScreenHeader eyebrow="Patterns in your data" title="Insights" />
      <InsightsView data={data} />
    </>
  );
}
