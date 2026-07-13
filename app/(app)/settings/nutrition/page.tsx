import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { ScreenHeader } from "@/components/ScreenHeader";
import { Card } from "@/components/ui/Card";
import { ChevronLeftIcon } from "@/components/icons";
import { HabitEditor } from "@/modules/nutrition/HabitEditor";
import { GoalsEditor } from "@/modules/nutrition/GoalsEditor";
import { parseNutritionGoals } from "@/lib/nutritionDiary";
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

  const [{ data: habits }, { data: settings }] = await Promise.all([
    supabase
      .from("nutrition_habits")
      .select("id, habit_name")
      .eq("user_id", user.id)
      .eq("active", true)
      .order("sort_order"),
    supabase.from("user_settings").select("settings").eq("user_id", user.id).maybeSingle(),
  ]);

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
        eyebrow="Habits and goals"
        eyebrowClassName="text-module-nutrition"
        title="Nutrition"
      />

      <div className="mb-2.5 px-1">
        <h2 className="text-caption2 font-semibold uppercase tracking-[0.08em] text-label-2">
          Daily habits
        </h2>
      </div>
      <Card>
        <HabitEditor
          items={(habits ?? []).map((h) => ({ id: h.id, name: h.habit_name }))}
        />
      </Card>
      <p className="mt-3 px-1 text-caption text-label-3">
        Simple yes/no behaviors — they stay separate from the numbers below.
      </p>

      <div className="mb-2.5 mt-7 px-1">
        <h2 className="text-caption2 font-semibold uppercase tracking-[0.08em] text-label-2">
          Diary goals
        </h2>
      </div>
      <Card>
        <GoalsEditor goals={parseNutritionGoals(settings?.settings)} />
      </Card>
    </>
  );
}
