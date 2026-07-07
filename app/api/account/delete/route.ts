import { NextResponse } from "next/server";
import { requireUser } from "@/lib/server/require-user";
import { createAdminClient } from "@/lib/supabase/admin";
import { isSupabaseConfigured } from "@/lib/supabase/env";

export const dynamic = "force-dynamic";

const BUCKET = "glow-photos";

/** Recursively collect every object path under a prefix (storage list is per folder). */
async function collectPaths(
  admin: ReturnType<typeof createAdminClient>,
  prefix: string,
): Promise<string[]> {
  const { data: entries, error } = await admin.storage
    .from(BUCKET)
    .list(prefix, { limit: 1000 });
  if (error || !entries) return [];

  const paths: string[] = [];
  for (const entry of entries) {
    const full = `${prefix}/${entry.name}`;
    // Folders come back without an id; files have one.
    if (entry.id) paths.push(full);
    else paths.push(...(await collectPaths(admin, full)));
  }
  return paths;
}

/**
 * Deletes the CALLER's account: photos first, then the auth user — every
 * table row cascades via FK (spec §7.6). Requires the service-role key,
 * which only lives server-side (spec §9).
 */
export async function POST() {
  if (!isSupabaseConfigured) {
    return NextResponse.json({ error: "Supabase not configured" }, { status: 501 });
  }

  let auth: Awaited<ReturnType<typeof requireUser>>;
  try {
    auth = await requireUser();
  } catch {
    return NextResponse.json({ error: "Not authenticated" }, { status: 401 });
  }
  const userId = auth.user.id;

  let admin: ReturnType<typeof createAdminClient>;
  try {
    admin = createAdminClient();
  } catch {
    return NextResponse.json(
      { error: "SUPABASE_SERVICE_ROLE_KEY is not configured on the server" },
      { status: 501 },
    );
  }

  const paths = await collectPaths(admin, userId);
  for (let i = 0; i < paths.length; i += 100) {
    await admin.storage.from(BUCKET).remove(paths.slice(i, i + 100));
  }

  const { error } = await admin.auth.admin.deleteUser(userId);
  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  return NextResponse.json({ ok: true });
}
