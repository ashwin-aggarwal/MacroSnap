import { describe, expect, it } from "vitest";
import { CATALOG, KEY_PROVIDERS, fmtSmallUsd, photoCostUsd } from "@/lib/ai/catalog";
import { openKey, sealKey } from "@/lib/ai/key-crypto";
import { estimateCostUsd } from "@/lib/ai/pricing";

const SECRET = "a-test-secret-that-is-long-enough-000";

describe("saved API keys", () => {
  it("opens only with the same secret and the same owner", () => {
    const sealed = sealKey(SECRET, "ana:openai", "sk-test-1234");
    expect(sealed).not.toContain("sk-test");
    expect(openKey(SECRET, "ana:openai", sealed)).toBe("sk-test-1234");
    expect(openKey(SECRET, "ben:openai", sealed)).toBeNull();
    expect(openKey(SECRET, "ana:gemini", sealed)).toBeNull();
    expect(openKey(`${SECRET}x`, "ana:openai", sealed)).toBeNull();
    expect(sealKey(SECRET, "ana:openai", "sk-test-1234")).not.toBe(sealed);
  });
  it("refuses damaged or shortened data", () => {
    const [v, iv, tag, body] = sealKey(SECRET, "a", "secret").split(".");
    expect(openKey(SECRET, "a", [v, iv, tag.slice(0, 8), body].join("."))).toBeNull();
    expect(openKey(SECRET, "a", [v, iv, tag, `${body[0] === "A" ? "B" : "A"}${body.slice(1)}`].join("."))).toBeNull();
    expect(openKey(SECRET, "a", "nonsense")).toBeNull();
  });
});

describe("model catalogue", () => {
  it("has a known price for every model, cheapest first", () => {
    for (const p of KEY_PROVIDERS) {
      const costs = CATALOG[p].models.map((m) => {
        expect(estimateCostUsd(p, m.id, 1, 1)).not.toBeNull();
        return photoCostUsd(p, m.id);
      });
      expect(costs).toEqual([...costs].sort((a, b) => a - b));
    }
  });
  it("formats small amounts in cents", () => {
    expect(fmtSmallUsd(0.0007)).toBe("0.07¢");
    expect(fmtSmallUsd(0.056)).toBe("5.6¢");
    expect(fmtSmallUsd(0.28)).toBe("28¢");
    expect(fmtSmallUsd(8.4)).toBe("$8.40");
  });
});
