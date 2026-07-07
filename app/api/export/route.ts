import { NextResponse } from "next/server";
import { requireUser } from "@/lib/server/require-user";
import { isSupabaseConfigured } from "@/lib/supabase/env";
import { todayISO } from "@/lib/dates";

export const dynamic = "force-dynamic";

/** One JSON download of everything the caller owns (spec §7.6). RLS scopes every select. */
export async function GET() {
  if (!isSupabaseConfigured) {
    return NextResponse.json({ error: "Supabase not configured" }, { status: 501 });
  }

  let auth: Awaited<ReturnType<typeof requireUser>>;
  try {
    auth = await requireUser();
  } catch {
    return NextResponse.json({ error: "Not authenticated" }, { status: 401 });
  }
  const { supabase, user } = auth;

  const tables = [
    "user_settings",
    "daily_logs",
    "style_items",
    "skin_routine_steps",
    "skin_products",
    "fitness_sessions",
    "fitness_goals",
    "nutrition_habits",
    "streaks",
  ] as const;

  const results = await Promise.all(
    tables.map((t) => supabase.from(t).select("*").eq("user_id", user.id)),
  );

  const firstError = results.find((r) => r.error)?.error;
  if (firstError) {
    return NextResponse.json({ error: firstError.message }, { status: 500 });
  }

  const data = Object.fromEntries(
    tables.map((t, i) => [t, results[i]?.data ?? []]),
  );

  const body = JSON.stringify(
    {
      app: "glow",
      version: 1,
      exported_at: new Date().toISOString(),
      user: { id: user.id, email: user.email },
      data,
    },
    null,
    2,
  );

  return new NextResponse(body, {
    headers: {
      "content-type": "application/json",
      "content-disposition": `attachment; filename="glow-export-${todayISO()}.json"`,
    },
  });
}
