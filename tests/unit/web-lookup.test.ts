import { afterEach, describe, expect, it, vi } from "vitest";
import { estimateCostUsd } from "@/lib/ai/pricing";
import { buildProvider } from "@/lib/ai/registry";
import { AiLookupSchema, type AiLookup } from "@/lib/ai/schema";
import { draftFromLookup, MAX_SEARCHES } from "@/lib/library/web";

const url = "https://example.com/burrito";
const found: AiLookup = { found: true, name: "Burrito", brand: "Grill", serving_size_text: "1 burrito (400g)", source_url: url, nutrients: [{ key: "calories", value: 760, unit: "kcal" }, { key: "protein", value: 45, unit: "g" }, { key: "total fat", value: 26, unit: "g" }, { key: "carbohydrates", value: 86, unit: "g" }] };

describe("a food from the web", () => {
  it("becomes a draft that names its page", () => {
    expect(draftFromLookup(found, [url])).toMatchObject({ name: "Burrito", dataSource: "web", servingGrams: 400, sourceDetail: { url }, warnings: [], nutrients: { fat: { value: 26, source: "database" } } });
  });
  it("is dropped when the page was not in the results, or nothing was found", () => {
    expect(draftFromLookup(found, ["https://example.com/other"])).toBeNull();
    expect(draftFromLookup({ ...found, source_url: "javascript:alert(1)" }, ["javascript:alert(1)"])).toBeNull();
    expect(draftFromLookup({ ...found, found: false }, [url])).toBeNull();
    expect(draftFromLookup({ ...found, nutrients: [] }, [url])).toBeNull();
  });
  it("counts the search fee, so the spending limit sees it", () => {
    expect(estimateCostUsd("anthropic", "claude-haiku-5-5", 33_033, 881, 2)).toBeCloseTo(0.0237, 4);
  });
  it("lets Claude search no more than twice", async () => {
    let body: { tools?: unknown[] } = {};
    vi.stubGlobal("fetch", vi.fn(async (_: unknown, init: { body: string }) => {
      body = JSON.parse(init.body);
      return new Response("{}", { status: 400, headers: { "content-type": "application/json" } });
    }));
    await buildProvider("anthropic", "claude-haiku-5-5", "test").structured({ system: "s", text: "t", schema: AiLookupSchema, schemaName: "food_lookup", webSearches: MAX_SEARCHES, maxOutputTokens: 10, maxRetries: 0 }).catch(() => undefined);
    vi.unstubAllGlobals();
    expect(body.tools).toEqual([{ type: "web_search_20250305", name: "web_search", max_uses: 2 }]);
  });
});

describe("which model does what", () => {
  afterEach(() => vi.unstubAllEnvs());
  it("the chosen model judges photos, the cheapest does the rest", async () => {
    vi.stubEnv("AI_PROVIDER", "anthropic");
    vi.stubEnv("AI_MODEL", "claude-opus-5-6");
    vi.stubEnv("ANTHROPIC_API_KEY", "test");
    // Settings are read once, so load the code again with these.
    vi.resetModules();
    const { simpleProviderFor, visionProviderFor } = await import("@/lib/ai/credentials");
    const ctx = { userId: "u", admin: null, prefs: { ai_provider: null } } as unknown as Parameters<typeof visionProviderFor>[0];
    expect((await visionProviderFor(ctx)).model).toBe("claude-opus-5-6");
    expect((await simpleProviderFor(ctx)).model).toBe("claude-haiku-5-5");
  });
});
