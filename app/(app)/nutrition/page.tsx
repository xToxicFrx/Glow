import type { Metadata } from "next";
import Link from "next/link";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { ScreenHeader } from "@/components/ScreenHeader";
import { Card } from "@/components/ui/Card";
import { NutritionPreview } from "@/modules/nutrition/NutritionPreview";
import { NutritionLogCard } from "@/modules/nutrition/NutritionLogCard";
import { DiaryView } from "@/modules/nutrition/DiaryView";
import { loadNutritionData } from "@/modules/nutrition/queries";
import { loadDiaryData } from "@/modules/nutrition/diary.queries";
import { BodyMetricsCard } from "@/modules/body/BodyMetricsCard";
import { loadBodyData } from "@/modules/body/queries";
import { isSupabaseConfigured } from "@/lib/supabase/env";
import { createServerSupabase } from "@/lib/supabase/server";
import { addDays, todayInTimeZone } from "@/lib/dates";

export const metadata: Metadata = { title: "Nutrition" };

const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;

export default async function NutritionPage({
  searchParams,
}: {
  searchParams: { date?: string };
}) {
  const header = (
    <ScreenHeader
      eyebrow="Diary, habits, and what you track"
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

  const todayIso = todayInTimeZone(cookies().get("glow-tz")?.value);
  // Diary browsing is bounded: no future days, and at most a year back.
  const requested = searchParams.date;
  const dateIso =
    requested &&
    ISO_DATE.test(requested) &&
    requested <= todayIso &&
    requested >= addDays(todayIso, -365)
      ? requested
      : todayIso;

  const [{ habits, todayLog }, { heightCm, today: todayBody }, diary] =
    await Promise.all([
      loadNutritionData(supabase, user.id, todayIso),
      loadBodyData(supabase, user.id, todayIso),
      loadDiaryData(supabase, user.id, dateIso),
    ]);

  return (
    <>
      {header}

      <DiaryView date={dateIso} data={diary} />

      {/* Until the diary migration runs, the v1.1 manual totals card keeps working. */}
      {!diary.ready ? (
        <div className="mt-4">
          <NutritionLogCard entry={todayLog} />
        </div>
      ) : null}

      <div className="mt-5">
        <BodyMetricsCard heightCm={heightCm} today={todayBody} />
      </div>

      <div className="mb-2.5 mt-7 flex items-center justify-between px-1">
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
        {habits.length === 0 ? (
          <p className="px-4 py-4 text-caption text-label-3">
            No habits yet — tap Manage to add your checkboxes.
          </p>
        ) : (
          habits.map((h) => (
            <div key={h.id} className="flex items-center gap-3.5 px-4 py-3">
              <span
                className="size-[7px] shrink-0 rounded-full"
                style={{ backgroundColor: "var(--module-nutrition)" }}
              />
              <span className="text-body">{h.name}</span>
            </div>
          ))
        )}
      </Card>
      <p className="mt-3 px-1 text-caption text-label-2">
        Check them off on <Link href="/today" className="text-blue">Today</Link> —
        this list defines what shows up there.
      </p>
    </>
  );
}
