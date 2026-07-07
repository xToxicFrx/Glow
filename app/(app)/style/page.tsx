import type { Metadata } from "next";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { ScreenHeader } from "@/components/ScreenHeader";
import { StylePreview } from "@/modules/style/StylePreview";
import { FitSection } from "@/modules/style/FitSection";
import {
  FitsGrid,
  SewingSection,
  SignatureSection,
  WishlistSection,
} from "@/modules/style/StyleSections";
import { loadStyleData } from "@/modules/style/queries";
import { isSupabaseConfigured } from "@/lib/supabase/env";
import { createServerSupabase } from "@/lib/supabase/server";
import { todayInTimeZone } from "@/lib/dates";

export const metadata: Metadata = { title: "Style" };

export default async function StylePage() {
  const header = (
    <ScreenHeader
      eyebrow="What you wore"
      eyebrowClassName="text-module-style"
      title="Style"
    />
  );

  if (!isSupabaseConfigured) {
    return (
      <>
        {header}
        <StylePreview />
      </>
    );
  }

  const supabase = createServerSupabase();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/login");

  const todayIso = todayInTimeZone(cookies().get("glow-tz")?.value);
  const { todayFit, fits, wishlist, signature, sewing } = await loadStyleData(
    supabase,
    user.id,
    todayIso,
  );

  return (
    <>
      {header}
      <FitSection todayFit={todayFit} />
      <FitsGrid fits={fits.filter((f) => f.date !== todayIso)} />
      <WishlistSection items={wishlist} />
      <SignatureSection items={signature} />
      <SewingSection items={sewing} />
    </>
  );
}
