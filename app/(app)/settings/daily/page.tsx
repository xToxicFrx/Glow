import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { ScreenHeader } from "@/components/ScreenHeader";
import { ChevronLeftIcon } from "@/components/icons";
import { DailyItemsSettings } from "@/modules/settings/DailyItemsSettings";
import {
  RemindersSettings,
  type ReminderPref,
} from "@/modules/settings/RemindersSettings";
import { isSupabaseConfigured } from "@/lib/supabase/env";
import { createServerSupabase } from "@/lib/supabase/server";
import { getFitRequired } from "@/lib/server/satisfaction";

export const metadata: Metadata = { title: "Daily items" };

function readReminderPref(settings: unknown): ReminderPref {
  const s = settings && typeof settings === "object" ? (settings as Record<string, unknown>) : {};
  const re = s.reminder_evening;
  if (re && typeof re === "object" && !Array.isArray(re)) {
    const r = re as Record<string, unknown>;
    return {
      enabled: r.enabled === true,
      time: typeof r.time === "string" ? r.time : "21:00",
    };
  }
  return { enabled: false, time: "21:00" };
}

export default async function DailySettingsPage() {
  if (!isSupabaseConfigured) redirect("/settings");

  const supabase = createServerSupabase();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/login");

  const [fitRequired, settingsRes] = await Promise.all([
    getFitRequired(supabase, user.id),
    supabase.from("user_settings").select("settings").eq("user_id", user.id).maybeSingle(),
  ]);
  const reminder = readReminderPref(settingsRes.data?.settings);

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

      <h2 className="mb-2.5 mt-8 px-1 text-caption2 font-semibold uppercase tracking-[0.08em] text-label-2">
        Reminders
      </h2>
      <RemindersSettings initial={reminder} />
    </>
  );
}
