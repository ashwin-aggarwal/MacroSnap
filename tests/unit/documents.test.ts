import { deflateSync } from "node:zlib";
import { afterEach, describe, expect, it, vi } from "vitest";
import { buildProvider } from "@/lib/ai/registry";
import { AiDocumentSchema, MAX_DOCUMENT_FOODS } from "@/lib/ai/schema";
import { countPdfPages } from "@/lib/documents/pdf";
import { documentFoods } from "@/lib/documents/service";

const pdf = (body: string | Buffer) => Buffer.concat([Buffer.from("%PDF-1.7\n"), Buffer.from(body as string, "latin1"), Buffer.from("\n%%EOF")]);
const packed = (text: string) => {
  const data = deflateSync(Buffer.from(text));
  return pdf(Buffer.concat([Buffer.from(`1 0 obj <</Type /ObjStm /N 3 /Filter /FlateDecode /Length ${data.length}>>\nstream\r\n`), data, Buffer.from("\r\nendstream endobj")]));
};

describe("PDF pages", () => {
  it("counts plain and compressed pages, but not the page list", () => {
    expect(countPdfPages(pdf("<</Type /Pages /Count 2>> <</Type/Page /Parent 1 0 R>> <</Type /Page>>"))).toBe(2);
    expect(countPdfPages(packed("<</Type/Pages/Count 3>><</Type/Page>><</Type/Page>><</Type/Page>>"))).toBe(3);
  });
  it("refuses what it cannot count", () => {
    expect(countPdfPages(Buffer.from("hello there"))).toBeNull();
    expect(countPdfPages(pdf("nothing"))).toBeNull();
    expect(countPdfPages(pdf("<</Type /Page>> trailer <</Encrypt 5 0 R>>"))).toBeNull();
    expect(countPdfPages(packed(" ".repeat(9 * 1024 * 1024)))).toBeNull();
  });
});

describe("foods from a document", () => {
  const n = (key: string, value: number, unit = "g") => ({ key, value, unit });
  const read = (foods: object[]) => documentFoods(AiDocumentSchema.parse({ readable: true, title: null, more_foods: false, foods }));
  const base = { brand: null, serving_size_text: null };
  it("keeps printed numbers as label values and warns only when they do not add up", () => {
    const [good, bad] = read([
      { ...base, name: "Soup", nutrients: [n("calories", 180, "kcal"), n("protein", 4), n("Total Carbohydrate", 24), n("fat", 8)] },
      { ...base, name: "Muffin", serving_size_text: "1 muffin (110g)", nutrients: [n("calories", 90, "kcal"), n("protein", 6), n("carbs", 55), n("fat", 16)] },
    ]);
    expect(good).toMatchObject({ servingLabel: "1 serving", servingGrams: null, warnings: [], nutrients: { carbs: { value: 24, source: "label" } } });
    expect(good.nutrients.sodium).toBeUndefined();
    expect(bad.servingGrams).toBe(110);
    expect(bad.warnings[0]).toMatch(/don't fit/);
  });
  it("drops lines without a name or any number, and limits the list", () => {
    expect(read([{ ...base, name: " ", nutrients: [n("fat", 1)] }, { ...base, name: "Water", nutrients: [] }])).toEqual([]);
    const many = Array.from({ length: MAX_DOCUMENT_FOODS + 1 }, () => ({ ...base, name: "x", nutrients: [] }));
    expect(AiDocumentSchema.safeParse({ readable: true, title: null, more_foods: false, foods: many }).success).toBe(false);
  });
});

describe("sending a PDF", () => {
  afterEach(() => vi.unstubAllGlobals());
  it.each(["anthropic", "openai", "gemini"] as const)("%s gets the file itself", async (id) => {
    let sent = "";
    const spy = vi.fn(async (input: unknown, init?: { body?: unknown }) => {
      sent = String(init?.body ?? (input instanceof Request ? await input.clone().text() : ""));
      return new Response("{}", { status: 400, headers: { "content-type": "application/json" } });
    });
    vi.stubGlobal("fetch", spy);
    const provider = buildProvider(id, "test-model", "test");
    await provider.structured({ system: "s", text: "t", pdf: { base64: "UERG" }, schema: AiDocumentSchema, schemaName: "food_document", maxOutputTokens: 10, maxRetries: 0 }).catch(() => undefined);
    expect(spy).toHaveBeenCalled();
    expect(sent).toContain("UERG");
    expect(sent).toContain("application/pdf");
  });
  it("a service that cannot take one says so", async () => {
    vi.stubEnv("OLLAMA_BASE_URL", "http://localhost:1");
    const provider = buildProvider("ollama", "test-model");
    expect(provider.supportsPdf).toBe(false);
    await expect(provider.structured({ system: "s", text: "t", pdf: { base64: "UERG" }, schema: AiDocumentSchema, schemaName: "food_document", maxOutputTokens: 10 })).rejects.toMatchObject({ code: "unsupported" });
    vi.unstubAllEnvs();
  });
});
