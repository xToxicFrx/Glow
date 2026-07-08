import type { createServerSupabase } from "@/lib/supabase/server";
import type { DailyReadContent } from "@/lib/dailyRead";

type Supabase = ReturnType<typeof createServerSupabase>;

export type DailyReadEntry = { date: string; content: DailyReadContent };

/** Recent cached daily reads, newest first — a read-only log over daily_reads. */
export async function loadDailyReadHistory(
  supabase: Supabase,
  userId: string,
  limit = 14,
): Promise<DailyReadEntry[]> {
  const { data } = await supabase
    .from("daily_reads")
    .select("read_date, content")
    .eq("user_id", userId)
    .order("read_date", { ascending: false })
    .limit(limit);

  return (data ?? []).map((r) => ({
    date: r.read_date,
    content: r.content as DailyReadContent,
  }));
}
