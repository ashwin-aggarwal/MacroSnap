import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { errorResponse } from "@/lib/http/errors";
import { generateToken } from "@/lib/shortcuts/tokens";
import { requireApiUser } from "@/lib/user/context";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const ctx = await requireApiUser();
    const { data } = await ctx.db.from("shortcut_credentials").select("id, name, token_prefix, scopes, last_used_at, revoked_at, created_at").eq("user_id", ctx.userId).order("created_at", { ascending: false });
    return NextResponse.json({ tokens: data ?? [] });
  } catch (err) {
    return errorResponse(err);
  }
}

/** Create a credential. The plain token is returned exactly once. */
export async function POST(req: NextRequest) {
  try {
    const ctx = await requireApiUser();
    const { name } = z.object({ name: z.string().min(1).max(60).default("iPhone Shortcut") }).parse(await req.json().catch(() => ({})));
    const { token, hash, prefix } = generateToken();
    const { data, error } = await ctx.db.from("shortcut_credentials").insert({ user_id: ctx.userId, name, token_hash: hash, token_prefix: prefix }).select("id, name, token_prefix, created_at").single();
    if (error) throw new Error(error.message);
    return NextResponse.json({ token, credential: data }, { status: 201 });
  } catch (err) {
    return errorResponse(err);
  }
}
