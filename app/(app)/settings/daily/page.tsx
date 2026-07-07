import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { ScreenHeader } from "@/components/ScreenHeader";
import { ChevronLeftIcon } from "@/components/icons";
import { DailyItemsSettings } from "@/modules/settings/DailyItemsSettings";
import { isSupabaseConfigured } from "@/lib/supabase/env";
import { createServerSupabase } from "@/lib/supabase/server";
import { getFitRequired } from "@/lib/server/satisfaction";

export const metadata: Metadata = { title: "Daily items" };

export default async function DailySettingsPage() {
  if (!isSupabaseConfigured) redirect("/settings");

  const supabase = createServerSupabase();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/login");

  const fitRequired = await getFitRequired(supabase, user.id);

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
        eyebrow="What Today asks of you"
        eyebrowClassName="text-glow"
        title="Daily items"
      />

      <DailyItemsSettings fitRequired={fitRequired} />

      <p className="mt-4 px-1 text-caption text-label-3">
        Skincare steps and nutrition habits have their own editors — routines
        define the rest of the checklist. Training days never demand a session;
        rest days count on their own.
      </p>
    </>
  );
}
