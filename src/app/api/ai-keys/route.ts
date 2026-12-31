import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { KEY_PROVIDERS, offersModel } from "@/lib/ai/catalog";
import { chooseKey, deleteKey, saveKey } from "@/lib/ai/credentials";
import { buildProvider } from "@/lib/ai/registry";
import { errorResponse, HttpError } from "@/lib/http/errors";
import { rateLimit } from "@/lib/http/ratelimit";
import { requireApiUser } from "@/lib/user/context";

export const dynamic = "force-dynamic";

const Provider = z.enum(KEY_PROVIDERS);
const Save = z
  .object({ provider: Provider, key: z.string().trim().regex(/^[\x21-\x7e]{20,300}$/), model: z.string().max(80) })
  .refine((b) => offersModel(b.provider, b.model), "Unknown model");
const Choose = z.object({ provider: Provider.nullable(), model: z.string().max(80).optional() }).refine((b) => !b.provider || !b.model || offersModel(b.provider, b.model), "Unknown model");

/** Check a key with its company (a free request), then keep it encrypted. */
export async function PUT(req: NextRequest) {
  try {
    const ctx = await requireApiUser();
    const limit = await rateLimit(ctx.admin, `ai-keys:${ctx.userId}`, 10, 600);
    if (!limit.ok) throw new HttpError(429, "Too many tries. Wait a few minutes.", "rate_limited");
    const parsed = Save.safeParse(await req.json());
    if (!parsed.success) throw new HttpError(400, "That does not look like an API key. Copy the whole key, with no spaces.", "validation");
    const { provider, key, model } = parsed.data;
    const check = await buildProvider(provider, model, key).healthCheck();
    if (!check.ok) throw new HttpError(400, `${check.message} The key was not saved.`, "key_rejected");
    await saveKey(ctx, provider, key, model);
    return NextResponse.json({ ok: true });
  } catch (err) {
    return errorResponse(err);
  }
}

export async function PATCH(req: NextRequest) {
  try {
    const ctx = await requireApiUser();
    const { provider, model } = Choose.parse(await req.json());
    await chooseKey(ctx, provider, model);
    return NextResponse.json({ ok: true });
  } catch (err) {
    return errorResponse(err);
  }
}

export async function DELETE(req: NextRequest) {
  try {
    const ctx = await requireApiUser();
    const { provider } = z.object({ provider: Provider }).parse(await req.json());
    await deleteKey(ctx, provider);
    return NextResponse.json({ ok: true });
  } catch (err) {
    return errorResponse(err);
  }
}
