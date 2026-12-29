import { NextResponse, type NextRequest } from "next/server";
import { errorResponse, HttpError } from "@/lib/http/errors";
import { lookupIdempotent, requestFingerprint, storeIdempotent } from "@/lib/http/idempotency";
import { rateLimit } from "@/lib/http/ratelimit";
import { logMeal } from "@/lib/meals/log";
import { readShortcutInput } from "@/lib/shortcuts/parse";
import { resolveToken } from "@/lib/shortcuts/tokens";
import { createSupabaseAdminClient } from "@/lib/supabase/server";
import { contextForUserId } from "@/lib/user/context";
import type { Json } from "@/lib/supabase/database.types";

export const dynamic = "force-dynamic";
export const maxDuration = 120;

/**
 * iOS Shortcuts endpoint. Bearer token auth (hashed, revocable). Send a
 * multipart form with `photo` (file) and/or `note` (text); other shapes are
 * accepted too, see readShortcutInput.
 * Optional `Idempotency-Key` header makes retries safe.
 */
export async function POST(req: NextRequest) {
  try {
    const ip = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ?? "unknown";
    const admin = createSupabaseAdminClient();
    const rl = await rateLimit(admin, `shortcut:${ip}`, 30, 60);
    if (!rl.ok) throw new HttpError(429, "Too many requests", "rate_limited");

    const auth = req.headers.get("authorization") ?? "";
    const token = auth.toLowerCase().startsWith("bearer ") ? auth.slice(7).trim() : null;
    const cred = await resolveToken(admin, token);
    if (!cred) throw new HttpError(401, "Invalid or revoked token", "unauthenticated");
    if (!cred.scopes.includes("meals:write")) throw new HttpError(403, "Token cannot log meals", "forbidden");
    const ctx = await contextForUserId(admin, cred.userId);

    const { photos, note, received } = await readShortcutInput(req);
    if (!photos.length && !note) throw new HttpError(400, `Send a photo, a note, or both. Received: ${received}.`, "empty");

    const idemKey = req.headers.get("idempotency-key")?.slice(0, 120) ?? null;
    const fingerprint = requestFingerprint([note, ...photos]);
    if (idemKey) {
      const prior = await lookupIdempotent(admin, ctx.userId, idemKey, fingerprint);
      if (prior === "conflict") throw new HttpError(409, "Idempotency key reused with a different request", "idempotency_conflict");
      if (prior) return NextResponse.json(prior.body, { status: prior.status });
    }

    const result = await logMeal(ctx, { photos, context: note || null, eatenAt: null, mealType: null, source: "shortcut", review: false, dedupeWindowMinutes: 10 });
    if (result.kind !== "saved") throw new Error("unexpected preview");
    const m = result.meal;
    const kcal = m.totals.calories?.value;
    const protein = m.totals.protein?.value;
    const body = {
      ok: true,
      mealId: m.id,
      title: m.title,
      message: `Saved: ${m.title}${kcal != null ? `, ~${Math.round(kcal)} kcal` : ""}${protein != null ? `, ${Math.round(protein)} g protein` : ""}${result.clarifyingQuestion ? `. Question: ${result.clarifyingQuestion}` : ""}${result.isMock ? " (mock estimate)" : ""}`,
      calories: kcal ?? null,
      protein: protein ?? null,
      ingredients: m.ingredients.map((i) => i.name),
      clarifyingQuestion: result.clarifyingQuestion,
      url: `${process.env.NEXT_PUBLIC_APP_URL ?? ""}/meals/${m.id}`,
    };
    if (idemKey) await storeIdempotent(admin, ctx.userId, idemKey, fingerprint, 201, body as unknown as Json);
    return NextResponse.json(body, { status: 201 });
  } catch (err) {
    return errorResponse(err);
  }
}
