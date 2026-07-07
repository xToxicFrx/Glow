import type { Metadata } from "next";
import Link from "next/link";
import { ScreenHeader } from "@/components/ScreenHeader";
import { Card } from "@/components/ui/Card";
import { ListRow, SoonPill } from "@/components/ui/ListRow";
import { ChevronLeftIcon, SparkleIcon } from "@/components/icons";
import { SignOutButton } from "@/modules/settings/SignOutButton";
import { isSupabaseConfigured } from "@/lib/supabase/env";
import { createServerSupabase } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Settings" };

function SectionLabel({ children }: { children: React.ReactNode }) {
  return (
    <h2 className="mb-2.5 mt-7 px-1 text-caption2 font-semibold uppercase tracking-[0.08em] text-label-2">
      {children}
    </h2>
  );
}

export default async function SettingsPage() {
  const configured = isSupabaseConfigured;

  let email: string | null = null;
  if (configured) {
    const supabase = createServerSupabase();
    const {
      data: { user },
    } = await supabase.auth.getUser();
    email = user?.email ?? null;
  }

  const preview = !configured;
  const soon = preview ? <SoonPill label="Preview" /> : undefined;

  return (
    <>
      <Link
        href="/today"
        className="-ml-2 mt-2 inline-flex items-center gap-0.5 text-body text-blue"
      >
        <ChevronLeftIcon size={20} />
        Today
      </Link>

      <ScreenHeader title="Settings" />

      <Card>
        <div className="flex items-center gap-3.5 px-4 py-4">
          <span className="flex size-11 items-center justify-center rounded-full bg-surface-2">
            <SparkleIcon size={20} className="text-glow" />
          </span>
          <div className="min-w-0">
            <p className="truncate text-body">{email ?? "Preview mode"}</p>
            <p className="mt-0.5 text-caption text-label-2">
              {email ? "Signed in with Supabase" : "No Supabase project connected"}
            </p>
          </div>
        </div>
      </Card>

      <SectionLabel>Routines</SectionLabel>
      <Card className="divide-y">
        <ListRow
          title="Daily items"
          detail="Which items appear on Today"
          href="/settings/daily"
          trailing={soon}
          disabled={preview}
        />
        <ListRow
          title="Skincare routine"
          detail="AM & PM steps, order"
          href="/settings/skin"
          trailing={soon}
          disabled={preview}
        />
        <ListRow
          title="Nutrition habits"
          detail="Your checkbox list"
          href="/settings/nutrition"
          trailing={soon}
          disabled={preview}
        />
      </Card>

      <SectionLabel>Data</SectionLabel>
      <Card className="divide-y">
        {preview ? (
          <ListRow
            title="Export data"
            detail="Everything you own, as JSON"
            trailing={soon}
            disabled
          />
        ) : (
          <a href="/api/export" className="block">
            <ListRow title="Export data" detail="Everything you own, as JSON" />
          </a>
        )}
        <ListRow
          title="Delete account"
          detail="Erases all data and photos"
          href="/settings/delete"
          trailing={soon}
          disabled={preview}
          className="text-red"
        />
      </Card>

      <SectionLabel>Session</SectionLabel>
      <Card>
        {configured ? (
          <SignOutButton />
        ) : (
          <p className="px-4 py-3.5 text-center text-body text-label-3">
            Sign-in disabled in preview
          </p>
        )}
      </Card>

      <p className="mt-8 text-center text-caption text-label-3">
        Glow 0.1 · {configured ? "connected to Supabase" : "phase 2 preview"}
      </p>
    </>
  );
}
