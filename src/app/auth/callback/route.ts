import { NextResponse, type NextRequest } from "next/server";
import { safePath } from "@/lib/http/safe-path";
import { createSupabaseServerClient } from "@/lib/supabase/server";

/** Completes magic-link / OTP sign-in. */
export async function GET(req: NextRequest) {
  const code = req.nextUrl.searchParams.get("code");
  const tokenHash = req.nextUrl.searchParams.get("token_hash");
  const type = req.nextUrl.searchParams.get("type");
  const next = req.nextUrl.searchParams.get("next");
  const safeNext = safePath(next);
  const supabase = await createSupabaseServerClient();
  let error: string | null = null;
  if (code) {
    const res = await supabase.auth.exchangeCodeForSession(code);
    error = res.error?.message ?? null;
  } else if (tokenHash && type) {
    const res = await supabase.auth.verifyOtp({ token_hash: tokenHash, type: type as "magiclink" | "email" });
    error = res.error?.message ?? null;
  } else {
    error = "Missing sign-in code";
  }
  if (error) return NextResponse.redirect(new URL(`/login?error=${encodeURIComponent(error)}`, req.url));
  return NextResponse.redirect(new URL(safeNext, req.url));
}
