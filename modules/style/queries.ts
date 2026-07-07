import type { createServerSupabase } from "@/lib/supabase/server";

type Supabase = ReturnType<typeof createServerSupabase>;

export type Fit = { date: string; url: string };
export type WishlistItem = {
  id: string;
  title: string;
  link: string | null;
  priority: "low" | "medium" | "high";
};
export type SignaturePiece = { id: string; title: string; notes: string | null };
export type SewingProject = {
  id: string;
  title: string;
  status: "planning" | "cutting" | "sewing" | "done";
  notes: string | null;
};

function meta(value: unknown): Record<string, unknown> {
  return value && typeof value === "object" && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : {};
}

export async function loadStyleData(
  supabase: Supabase,
  userId: string,
  todayIso: string,
) {
  const { data: rows } = await supabase
    .from("style_items")
    .select("id, type, title, photo_path, item_date, status, metadata")
    .eq("user_id", userId)
    .order("item_date", { ascending: false, nullsFirst: false })
    .order("created_at", { ascending: false });

  const items = rows ?? [];
  const fitRows = items
    .filter((r) => r.type === "fit_of_day" && r.photo_path && r.item_date)
    .slice(0, 60);

  // Private bucket → short-lived signed URLs, batch-created (spec §9).
  const paths = fitRows.map((r) => r.photo_path as string);
  const urlByPath = new Map<string, string>();
  if (paths.length > 0) {
    const { data: signed } = await supabase.storage
      .from("glow-photos")
      .createSignedUrls(paths, 3600);
    for (const entry of signed ?? []) {
      if (entry.signedUrl && entry.path) {
        urlByPath.set(entry.path, entry.signedUrl);
      }
    }
  }

  const fits: Fit[] = fitRows
    .map((r) => ({
      date: r.item_date as string,
      url: urlByPath.get(r.photo_path as string) ?? "",
    }))
    .filter((f) => f.url !== "");

  const todayFit = fits.find((f) => f.date === todayIso) ?? null;

  const wishlist: WishlistItem[] = items
    .filter((r) => r.type === "wishlist")
    .map((r) => {
      const m = meta(r.metadata);
      const priority = m.priority;
      return {
        id: r.id,
        title: r.title ?? "Untitled",
        link: typeof m.link === "string" && m.link ? m.link : null,
        priority:
          priority === "low" || priority === "high" ? priority : "medium",
      };
    });

  const signature: SignaturePiece[] = items
    .filter((r) => r.type === "signature")
    .map((r) => {
      const m = meta(r.metadata);
      return {
        id: r.id,
        title: r.title ?? "Untitled",
        notes: typeof m.notes === "string" && m.notes ? m.notes : null,
      };
    });

  const sewing: SewingProject[] = items
    .filter((r) => r.type === "sewing_project")
    .map((r) => {
      const m = meta(r.metadata);
      return {
        id: r.id,
        title: r.title ?? "Untitled",
        status: r.status ?? "planning",
        notes: typeof m.notes === "string" && m.notes ? m.notes : null,
      };
    });

  return { todayFit, fits, wishlist, signature, sewing };
}
