import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { WelcomeFlow } from "@/modules/onboarding/WelcomeFlow";
import { isSupabaseConfigured } from "@/lib/supabase/env";
import { createServerSupabase } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Welcome" };

export default async function WelcomePage() {
  if (!isSupabaseConfigured) redirect("/today");

  const supabase = createServerSupabase();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/login");

  const { data: settings } = await supabase
    .from("user_settings")
    .select("onboarded_at")
    .eq("user_id", user.id)
    .maybeSingle();
  if (settings?.onboarded_at) redirect("/today");

  return <WelcomeFlow />;
}
