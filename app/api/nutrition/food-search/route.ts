import { NextResponse } from "next/server";
import { requireUser } from "@/lib/server/require-user";
import { normalizeOffSearch } from "@/lib/nutritionDiary";

// Food text search against Open Food Facts (free, no key). Server-side so
// the client gets one stable, normalized shape regardless of OFF quirks.

export const runtime = "nodejs";

const OFF_FIELDS =
  "code,product_name,product_name_de,product_name_en,brands,nutriments,serving_quantity,serving_size";
// OFF asks API users to identify themselves.
const OFF_USER_AGENT = "Glow habit tracker (personal project)";

export async function GET(request: Request) {
  try {
    await requireUser();
  } catch {
    return NextResponse.json({ error: "Not authenticated" }, { status: 401 });
  }

  const q = new URL(request.url).searchParams.get("q")?.trim() ?? "";
  if (q.length < 2 || q.length > 80) {
    return NextResponse.json({ hits: [] });
  }

  try {
    const url =
      "https://world.openfoodfacts.org/cgi/search.pl?action=process&json=1&search_simple=1" +
      `&page_size=24&fields=${OFF_FIELDS}&search_terms=${encodeURIComponent(q)}`;
    const res = await fetch(url, {
      headers: { "User-Agent": OFF_USER_AGENT },
      signal: AbortSignal.timeout(8000),
      next: { revalidate: 3600 },
    });
    if (!res.ok) throw new Error(`OFF ${res.status}`);
    const json = (await res.json()) as unknown;
    return NextResponse.json({ hits: normalizeOffSearch(json) });
  } catch {
    return NextResponse.json(
      { error: "Food search is unavailable right now — try again in a moment." },
      { status: 502 },
    );
  }
}
