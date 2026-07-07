"use server";

import { revalidatePath } from "next/cache";
import { fail, ok, requireUser, type ActionResult } from "@/lib/server/require-user";
import { recomputeStreaks } from "@/lib/server/satisfaction";

const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;
const MAX_PHOTO_BYTES = 10 * 1024 * 1024;
const PRIORITIES = ["low", "medium", "high"] as const;
const SEWING_STATUSES = ["planning", "cutting", "sewing", "done"] as const;
type SewingStatus = (typeof SEWING_STATUSES)[number];

function cleanTitle(title: string): string {
  const t = title.trim();
  if (!t || t.length > 120) throw new Error("Invalid title");
  return t;
}

/**
 * Upload/replace the fit for a given day. One fit per day is enforced by
 * the DB (partial unique index); re-shooting overwrites the same storage
 * path, so no orphaned objects accumulate.
 */
export async function uploadFit(formData: FormData): Promise<ActionResult> {
  try {
    const date = String(formData.get("date") ?? "");
    if (!ISO_DATE.test(date)) throw new Error("Invalid date");
    const file = formData.get("file");
    if (!(file instanceof File)) throw new Error("No photo");
    if (!file.type.startsWith("image/")) throw new Error("Not an image");
    if (file.size > MAX_PHOTO_BYTES) throw new Error("Photo too large (max 10 MB)");

    const { supabase, user } = await requireUser();
    const path = `${user.id}/style/fits/${date}.jpg`;

    const { error: uploadError } = await supabase.storage
      .from("glow-photos")
      .upload(path, file, { upsert: true, contentType: "image/jpeg" });
    if (uploadError) throw uploadError;

    const { data: existing } = await supabase
      .from("style_items")
      .select("id")
      .eq("user_id", user.id)
      .eq("type", "fit_of_day")
      .eq("item_date", date)
      .maybeSingle();

    if (existing) {
      const { error } = await supabase
        .from("style_items")
        .update({ photo_path: path })
        .eq("id", existing.id)
        .eq("user_id", user.id);
      if (error) throw error;
    } else {
      const { error } = await supabase.from("style_items").insert({
        user_id: user.id,
        type: "fit_of_day",
        item_date: date,
        photo_path: path,
      });
      if (error) throw error;
    }

    await recomputeStreaks(supabase, user.id, date);
    revalidatePath("/style");
    revalidatePath("/today");
    return ok(null);
  } catch (e) {
    return fail(e);
  }
}

export async function deleteFit(input: {
  date: string;
  fitDate: string;
}): Promise<ActionResult> {
  try {
    if (!ISO_DATE.test(input.date) || !ISO_DATE.test(input.fitDate)) {
      throw new Error("Invalid date");
    }
    const { supabase, user } = await requireUser();

    const { data: fit } = await supabase
      .from("style_items")
      .select("id, photo_path")
      .eq("user_id", user.id)
      .eq("type", "fit_of_day")
      .eq("item_date", input.fitDate)
      .maybeSingle();
    if (!fit) return ok(null);

    const { error } = await supabase
      .from("style_items")
      .delete()
      .eq("id", fit.id)
      .eq("user_id", user.id);
    if (error) throw error;

    if (fit.photo_path) {
      await supabase.storage.from("glow-photos").remove([fit.photo_path]);
    }

    await recomputeStreaks(supabase, user.id, input.date);
    revalidatePath("/style");
    revalidatePath("/today");
    return ok(null);
  } catch (e) {
    return fail(e);
  }
}

export async function addWishlistItem(input: {
  title: string;
  link: string;
  priority: string;
}): Promise<ActionResult> {
  try {
    const { supabase, user } = await requireUser();
    const priority = PRIORITIES.includes(input.priority as (typeof PRIORITIES)[number])
      ? input.priority
      : "medium";
    const link = input.link.trim().slice(0, 500);
    const { error } = await supabase.from("style_items").insert({
      user_id: user.id,
      type: "wishlist",
      title: cleanTitle(input.title),
      metadata: { link: link || null, priority },
    });
    if (error) throw error;
    revalidatePath("/style");
    return ok(null);
  } catch (e) {
    return fail(e);
  }
}

export async function addSignaturePiece(input: {
  title: string;
  notes: string;
}): Promise<ActionResult> {
  try {
    const { supabase, user } = await requireUser();
    const { error } = await supabase.from("style_items").insert({
      user_id: user.id,
      type: "signature",
      title: cleanTitle(input.title),
      metadata: { notes: input.notes.trim().slice(0, 500) || null },
    });
    if (error) throw error;
    revalidatePath("/style");
    return ok(null);
  } catch (e) {
    return fail(e);
  }
}

export async function addSewingProject(input: {
  title: string;
  notes: string;
}): Promise<ActionResult> {
  try {
    const { supabase, user } = await requireUser();
    const { error } = await supabase.from("style_items").insert({
      user_id: user.id,
      type: "sewing_project",
      title: cleanTitle(input.title),
      status: "planning",
      metadata: { notes: input.notes.trim().slice(0, 500) || null },
    });
    if (error) throw error;
    revalidatePath("/style");
    return ok(null);
  } catch (e) {
    return fail(e);
  }
}

export async function setSewingStatus(input: {
  id: string;
  status: string;
}): Promise<ActionResult> {
  try {
    if (!SEWING_STATUSES.includes(input.status as SewingStatus)) {
      throw new Error("Invalid status");
    }
    const { supabase, user } = await requireUser();
    const { error } = await supabase
      .from("style_items")
      .update({ status: input.status as SewingStatus })
      .eq("id", input.id)
      .eq("user_id", user.id)
      .eq("type", "sewing_project");
    if (error) throw error;
    revalidatePath("/style");
    return ok(null);
  } catch (e) {
    return fail(e);
  }
}

/** Wishlist / signature / sewing rows (fits go through deleteFit). */
export async function deleteStyleItem(input: { id: string }): Promise<ActionResult> {
  try {
    const { supabase, user } = await requireUser();
    const { data: item } = await supabase
      .from("style_items")
      .select("id, type, photo_path")
      .eq("id", input.id)
      .eq("user_id", user.id)
      .maybeSingle();
    if (!item || item.type === "fit_of_day") return ok(null);

    const { error } = await supabase
      .from("style_items")
      .delete()
      .eq("id", item.id)
      .eq("user_id", user.id);
    if (error) throw error;

    if (item.photo_path) {
      await supabase.storage.from("glow-photos").remove([item.photo_path]);
    }
    revalidatePath("/style");
    return ok(null);
  } catch (e) {
    return fail(e);
  }
}
