import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { ScreenHeader } from "@/components/ScreenHeader";
import { Card } from "@/components/ui/Card";
import { ChevronLeftIcon } from "@/components/icons";
import { HabitEditor } from "@/modules/nutrition/HabitEditor";
import { isSupabaseConfigured } from "@/lib/supabase/env";
import { createServerSupabase } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Nutrition habits" };

export default async function NutritionSettingsPage() {
  if (!isSupabaseConfigured) redirect("/settings");

  const supabase = createServerSupabase();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/login");

  const { data: habits } = await supabase
    .from("nutrition_habits")
    .select("id, habit_name")
    .eq("user_id", user.id)
    .eq("active", true)
    .order("sort_order");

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
        eyebrow="Your checkbox list"
        eyebrowClassName="text-module-nutrition"
        title="Nutrition habits"
      />

      <Card>
        <HabitEditor
          items={(habits ?? []).map((h) => ({ id: h.id, name: h.habit_name }))}
        />
      </Card>

      <p className="mt-4 px-1 text-caption text-label-3">
        Checkboxes only — numeric fields don’t exist in this app, by design.
      </p>
    </>
  );
}
