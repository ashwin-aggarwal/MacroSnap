import { describe, it, expect, afterEach, vi } from "vitest";
import { AiMealEstimateSchema, parseMealEstimate, stripCodeFence } from "@/lib/ai/schema";
import { MockProvider } from "@/lib/ai/providers/mock";
import { AiProviderError } from "@/lib/ai/types";
import { estimateCostUsd } from "@/lib/ai/pricing";

const valid = {
  is_food: true,
  title: "Toast",
  meal_type: "breakfast",
  ingredients: [{ name: "bread", quantity: 1, unit: "slice", grams: 30, preparation: null, confidence: 0.9, estimated_macros: null }],
  assumptions: [],
  confidence: 0.8,
  clarifying_question: null,
  nutrition_label: null,
};

describe("AI schema", () => {
  it("parses a valid payload, fenced or not", () => {
    expect(AiMealEstimateSchema.safeParse(valid).success).toBe(true);
    expect(parseMealEstimate("```json\n" + JSON.stringify(valid) + "\n```").ok).toBe(true);
  });
  it("rejects bad types, ranges and missing fields", () => {
    const bad = (o: object) => AiMealEstimateSchema.safeParse({ ...valid, ...o }).success;
    expect(bad({ ingredients: [{ ...valid.ingredients[0], unit: 5 }] })).toBe(false);
    expect(bad({ ingredients: [{ ...valid.ingredients[0], unit: "x".repeat(33) }] })).toBe(false);
    expect(bad({ confidence: 2 })).toBe(false);
    expect(bad({ title: undefined })).toBe(false);
    expect(parseMealEstimate("not json")).toEqual({ ok: false, error: "Provider returned non-JSON output" });
  });
  it("strips code fences", () => {
    expect(stripCodeFence("```json\n{}\n```")).toBe("{}");
    expect(stripCodeFence("```\n{}\n```")).toBe("{}");
    expect(stripCodeFence("  {} ")).toBe("{}");
  });
});

describe("MockProvider", () => {
  afterEach(() => vi.unstubAllEnvs());
  const req = (text: string) => ({ system: "s", text, schema: AiMealEstimateSchema, schemaName: "meal_estimate", maxOutputTokens: 100 });

  it("is deterministic for the same note", async () => {
    const p = new MockProvider();
    const [a, b] = await Promise.all([p.structured(req("two eggs")), p.structured(req("two eggs"))]);
    expect(a.data).toEqual(b.data);
    expect(a.data.title).toBe("Scrambled eggs on toast");
    expect((await p.structured(req("notfood"))).data.is_food).toBe(false);
  });
  it("fails on MOCK_AI_FAIL", async () => {
    vi.stubEnv("MOCK_AI_FAIL", "1");
    await expect(new MockProvider().structured(req("eggs"))).rejects.toBeInstanceOf(AiProviderError);
  });
});

describe("pricing", () => {
  it("estimates known models and returns null for unknown", () => {
    expect(estimateCostUsd("anthropic", "claude-sonnet-5-6", 1_000_000, 100_000)).toBeCloseTo(3);
    expect(estimateCostUsd("anthropic", "nope", 1, 1)).toBeNull();
    expect(estimateCostUsd("anthropic", "claude-sonnet-5-6", null, 1)).toBeNull();
  });
});
