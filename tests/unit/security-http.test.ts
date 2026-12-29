import { describe, it, expect, vi, afterEach } from "vitest";
import { generateToken, hashToken } from "@/lib/shortcuts/tokens";
import { requestFingerprint } from "@/lib/http/idempotency";
import { safePath } from "@/lib/http/safe-path";
import { contentSecurityPolicy } from "@/lib/http/csp";
import { rateLimit } from "@/lib/http/ratelimit";

describe("shortcut tokens", () => {
  it("generates msk_ tokens with matching hash and prefix", () => {
    const t = generateToken();
    expect(t.token).toMatch(/^msk_[A-Za-z0-9_-]{32}$/);
    expect(t.hash).toBe(hashToken(t.token));
    expect(t.hash).toMatch(/^[0-9a-f]{64}$/);
    expect(t.token.startsWith(t.prefix)).toBe(true);
    expect(generateToken().token).not.toBe(t.token);
  });
});

describe("requestFingerprint", () => {
  it("is stable and sensitive to content", () => {
    const a = requestFingerprint(["note", Buffer.from("img"), null]);
    expect(requestFingerprint(["note", Buffer.from("img")])).toBe(a);
    expect(requestFingerprint(["note", Buffer.from("imh")])).not.toBe(a);
  });
});

describe("rateLimit", () => {
  afterEach(() => vi.useRealTimers());
  it("blocks past the max and recovers after the window when no database is available", async () => {
    vi.useFakeTimers();
    expect((await rateLimit(null, "k", 2, 1)).ok).toBe(true);
    expect((await rateLimit(null, "k", 2, 1)).ok).toBe(true);
    expect(await rateLimit(null, "k", 2, 1)).toEqual({ ok: false, retryAfterSeconds: 1 });
    expect((await rateLimit(null, "other", 2, 1)).ok).toBe(true);
    vi.advanceTimersByTime(1000);
    expect((await rateLimit(null, "k", 2, 1)).ok).toBe(true);
  });
});

describe("safePath", () => {
  it("keeps local paths and rejects anything that leaves the site", () => {
    expect(safePath("/insights?q=1")).toBe("/insights?q=1");
    for (const bad of [null, "", "https://evil.test", "//evil.test", "/\\evil.test", "/\t/evil.test", "/.//evil.test", "javascript:alert(1)"]) expect(safePath(bad)).toBe("/");
  });
});

describe("contentSecurityPolicy", () => {
  it("allows only nonced scripts and forbids framing", () => {
    const csp = contentSecurityPolicy("abc", "https://x.supabase.co");
    const script = csp.split("; ").find((d) => d.startsWith("script-src"))!;
    expect(script).toContain("'nonce-abc'");
    expect(script).not.toMatch(/'unsafe-(inline|eval)'/);
    expect(csp).toContain("frame-ancestors 'none'");
    expect(csp).toContain("img-src 'self' blob: data: https://x.supabase.co");
  });
});
