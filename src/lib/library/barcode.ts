import "server-only";
import { HttpError } from "@/lib/http/errors";
import type { Db } from "@/lib/supabase/server";
import type { Json } from "@/lib/supabase/database.types";
import { canonicalBarcode, fromOpenFoodFacts, type FoodDraftData, type OffProduct } from "./product";

const FIELDS = "code,product_name,brands,serving_size,serving_quantity,serving_quantity_unit,nutriments";
const FOUND_TTL_DAYS = 180;
const MISSING_TTL_DAYS = 7;

/** Look a product up in Open Food Facts, keeping the answer. Only the barcode is sent. */
export async function lookupBarcode(admin: Db | null, code: string): Promise<{ draft: FoodDraftData | null; via: "product_cache" | "product_online" }> {
  const barcode = canonicalBarcode(code);
  const { data: cached } = admin ? await admin.from("barcode_products").select("product, fetched_at").eq("barcode", barcode).maybeSingle() : { data: null };
  const read = (product: unknown) => (product ? fromOpenFoodFacts(product as OffProduct, barcode) : null);
  if (cached && Date.now() - Date.parse(cached.fetched_at) < (cached.product ? FOUND_TTL_DAYS : MISSING_TTL_DAYS) * 86_400_000) return { draft: read(cached.product), via: "product_cache" };

  let product: OffProduct | null = null;
  try {
    const res = await fetch(`https://world.openfoodfacts.org/api/v2/product/${barcode}.json?fields=${FIELDS}`, { headers: { "user-agent": "MacroSnap/1.0" }, signal: AbortSignal.timeout(8000) });
    if (!res.ok && res.status !== 404) throw new Error(`status ${res.status}`);
    const body = (await res.json()) as { status?: number; product?: OffProduct };
    product = body.status === 1 && body.product ? body.product : null;
  } catch {
    if (cached) return { draft: read(cached.product), via: "product_cache" };
    throw new HttpError(502, "The product database is not answering. Photograph the label instead, or try again later.", "product_lookup_failed");
  }
  if (admin) await admin.from("barcode_products").upsert({ barcode, product: product as unknown as Json, fetched_at: new Date().toISOString() });
  return { draft: read(product), via: "product_online" };
}
