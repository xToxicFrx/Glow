import { NextResponse } from "next/server";
import { requireUser } from "@/lib/server/require-user";
import { normalizeOffProduct } from "@/lib/nutritionDiary";

// Barcode → product lookup against Open Food Facts.

export const runtime = "nodejs";

const OFF_FIELDS =
  "code,product_name,product_name_de,product_name_en,brands,nutriments,serving_quantity,serving_size";
const OFF_USER_AGENT = "Glow habit tracker (personal project)";

export async function GET(request: Request) {
  try {
    await requireUser();
  } catch {
    return NextResponse.json({ error: "Not authenticated" }, { status: 401 });
  }

  const code = new URL(request.url).searchParams.get("code")?.trim() ?? "";
  if (!/^\d{6,14}$/.test(code)) {
    return NextResponse.json({ error: "Not a valid barcode" }, { status: 400 });
  }

  try {
    const res = await fetch(
      `https://world.openfoodfacts.org/api/v2/product/${code}.json?fields=${OFF_FIELDS}`,
      {
        headers: { "User-Agent": OFF_USER_AGENT },
        signal: AbortSignal.timeout(8000),
        next: { revalidate: 3600 },
      },
    );
    if (res.status === 404) {
      return NextResponse.json(
        { error: "This product isn't in the food database yet." },
        { status: 404 },
      );
    }
    if (!res.ok) throw new Error(`OFF ${res.status}`);
    const json = (await res.json()) as { product?: unknown };
    const hit = normalizeOffProduct(json.product, "barcode");
    if (!hit) {
      return NextResponse.json(
        { error: "Found the product, but it has no usable nutrition data." },
        { status: 404 },
      );
    }
    return NextResponse.json({ hit });
  } catch {
    return NextResponse.json(
      { error: "Barcode lookup is unavailable right now — try again in a moment." },
      { status: 502 },
    );
  }
}
