import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { ScreenHeader } from "@/components/ScreenHeader";
import { Card } from "@/components/ui/Card";
import { NutritionPreview } from "@/modules/nutrition/NutritionPreview";
import { isSupabaseConfigured } from "@/lib/supabase/env";
import { createServerSupabase } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Nutrition" };

export default async function NutritionPage() {
  const header = (
    <ScreenHeader
      eyebrow="Habits, not numbers"
      eyebrowClassName="text-module-nutrition"
      title="Nutrition"
    />
  );

  if (!isSupabaseConfigured) {
    return (
      <>
        {header}
        <NutritionPreview />
      </>
    );
  }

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
      {header}
      <div className="mb-2.5 flex items-center justify-between px-1">
        <h2 className="text-caption2 font-semibold uppercase tracking-[0.08em] text-label-2">
          Daily habits
        </h2>
        <Link
          href="/settings/nutrition"
          className="text-caption font-medium text-blue"
        >
          Manage
        </Link>
      </div>
      <Card className="divide-y">
        {(habits ?? []).length === 0 ? (
          <p className="px-4 py-4 text-caption text-label-3">
            No habits yet — tap Manage to add your checkboxes.
          </p>
        ) : (
          (habits ?? []).map((h) => (
            <div key={h.id} className="flex items-center gap-3.5 px-4 py-3">
              <span
                className="size-[7px] shrink-0 rounded-full"
                style={{ backgroundColor: "var(--module-nutrition)" }}
              />
              <span className="text-body">{h.habit_name}</span>
            </div>
          ))
        )}
      </Card>
      <p className="mt-3 px-1 text-caption text-label-2">
        Check them off on <Link href="/today" className="text-blue">Today</Link> —
        this list defines what shows up there.
      </p>

      <p className="mt-7 text-center text-caption text-label-3">
        Habit checkboxes only — no calories, no weight, no numbers.
        <br />
        By design, permanently.
      </p>
    </>
  );
}
