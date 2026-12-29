import { NextRequest } from "next/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

const admin = vi.hoisted(() => vi.fn(() => { throw new Error("database reached"); }));
vi.mock("@/lib/supabase/server", () => ({ createSupabaseAdminClient: admin }));

async function call(secret: string | undefined, authorization?: string) {
  vi.resetModules();
  vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "http://127.0.0.1:54321");
  vi.stubEnv("NEXT_PUBLIC_SUPABASE_ANON_KEY", "placeholder-anon");
  vi.stubEnv("CRON_SECRET", secret);
  const { GET } = await import("@/app/api/cron/daily/route");
  return GET(new NextRequest("http://localhost/api/cron/daily", { headers: authorization ? { authorization } : {} }));
}

describe("daily cleanup access", () => {
  beforeEach(() => {
    admin.mockClear();
  });
  it.each([
    ["no header", "s3", undefined],
    ["a wrong secret", "s3", "Bearer nope"],
    ["an unset secret", undefined, "Bearer undefined"],
    ["an empty secret", "", "Bearer "],
  ])("rejects %s before touching data", async (_name, secret, header) => {
    expect((await call(secret, header)).status).toBe(401);
    expect(admin).not.toHaveBeenCalled();
  });
  it("lets the right secret through", async () => {
    await expect(call("s3", "Bearer s3")).rejects.toThrow("database reached");
  });
});
