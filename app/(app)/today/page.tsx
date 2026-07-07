import type { Metadata } from "next";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { TodayView } from "@/modules/today/TodayView";
import { mockTodayData } from "@/modules/today/mock";
import { loadTodayData } from "@/modules/today/queries";
import { isSupabaseConfigured } from "@/lib/supabase/env";
import { createServerSupabase } from "@/lib/supabase/server";
import { todayInTimeZone } from "@/lib/dates";

export const metadata: Metadata = { title: "Today" };

export default async function TodayPage() {
  if (!isSupabaseConfigured) {
    return <TodayView data={mockTodayData()} />;
  }

  const supabase = createServerSupabase();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/login");

  const timeZone = cookies().get("glow-tz")?.value;
  const todayIso = todayInTimeZone(timeZone);

  const { data, onboarded } = await loadTodayData(supabase, user.id, todayIso);
  if (!onboarded) redirect("/welcome");

  return <TodayView data={data} />;
}
