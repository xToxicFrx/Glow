import { createServerSupabase } from "@/lib/supabase/server";

/** Server actions / route handlers: get the session user or throw. */
export async function requireUser() {
  const supabase = createServerSupabase();
  const {
    data: { user },
    error,
  } = await supabase.auth.getUser();
  if (error || !user) throw new Error("Not authenticated");
  return { supabase, user };
}

export type ActionResult<T = null> =
  | { ok: true; data: T }
  | { ok: false; error: string };

export function ok<T>(data: T): ActionResult<T> {
  return { ok: true, data };
}

export function fail<T = null>(error: unknown): ActionResult<T> {
  return {
    ok: false,
    error: error instanceof Error ? error.message : "Something went wrong",
  };
}
