import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { ScreenHeader } from "@/components/ScreenHeader";
import { ChevronLeftIcon } from "@/components/icons";
import { DeleteAccountFlow } from "@/modules/settings/DeleteAccountFlow";
import { isSupabaseConfigured } from "@/lib/supabase/env";
import { createServerSupabase } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Delete account" };

export default async function DeleteAccountPage() {
  if (!isSupabaseConfigured) redirect("/settings");

  const supabase = createServerSupabase();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/login");

  return (
    <>
      <Link
        href="/settings"
        className="-ml-2 mt-2 inline-flex items-center gap-0.5 text-body text-blue"
      >
        <ChevronLeftIcon size={20} />
        Settings
      </Link>

      <ScreenHeader title="Delete account" />
      <DeleteAccountFlow />
    </>
  );
}
