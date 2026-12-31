import { describe, it, expect } from "vitest";
import { bestBundledMatch, searchBundledFoods } from "@/lib/food-db/search";

describe("bundled food search", () => {
  it.each([
    ["butter", /^butter\b/i],
    ["avocado", /^avocados?\b/i],
    ["chicken breast grilled", /chicken.*breast.*(roasted|grilled|cooked)/i],
    ["spinach cooked", /^spinach.*cooked/i],
    ["brown rice", /rice.*brown/i],
    ["salmon", /^fish, salmon.*cooked/i],
    ["salmon, cooked", /^fish, salmon.*cooked/i],
    ["egg", /^egg, whole, cooked/i],
    ["eggs", /^egg, whole, cooked/i],
    ["fried eggs", /^egg, whole, cooked, fried/i],
    ["rice", /^rice, white.*cooked/i],
    ["oats cooked", /oats.*cooked with water/i],
    ["oatmeal", /oats.*cooked with water/i],
    ["quinoa cooked", /^quinoa, cooked/i],
    ["lentils cooked", /^lentils.*cooked/i],
    ["pasta", /^pasta, cooked/i],
    ["spaghetti", /^pasta, cooked/i],
    ["milk", /^milk,/i],
    ["toast", /^bread.*toasted/i],
    ["olive oil", /^oil, olive/i],
    ["dried egg", /^egg.*dried/i],
    // The longer list must not push aside ordinary foods.
    ["beer", /beverage, beer/i],
    ["red wine", /beverage, wine/i],
    ["pretzels", /pretzels, hard/i],
    ["hot dog", /^frankfurter/i],
    ["fortune cookies", /^cookies, fortune/i],
    ["filet mignon", /^beef, tenderloin.*cooked/i],
  ])("ranks %s sensibly", (query, expected) => {
    expect(bestBundledMatch(query)?.description).toMatch(expected);
  });

  it("tells plain chicken tenderloin from breaded tenders and from skin-on chicken", () => {
    for (const q of ["chicken tenderloin", "grilled chicken tenderloins", "chicken tenderloin, roasted", "chicken tenders, grilled"]) {
      const m = bestBundledMatch(q)!;
      expect(m.description).toMatch(/breast, skinless.*meat only, cooked/i);
      expect(m.per100g.calories).toBeLessThan(170);
    }
    expect(bestBundledMatch("raw chicken tenderloin")?.description).toMatch(/breast, skinless.*raw/i);
    for (const q of ["chicken tenders", "breaded chicken tenders", "fried chicken tenders", "crispy chicken tenders"]) expect(bestBundledMatch(q)?.description).toMatch(/tenders/i);
    expect(bestBundledMatch("pork tenderloin")?.description).toMatch(/^pork.*tenderloin/i);
  });

  it("returns results sorted by score", () => {
    const scores = searchBundledFoods("chicken breast", 8).map((r) => r.score);
    expect(scores.length).toBeGreaterThan(1);
    expect(scores).toEqual([...scores].sort((a, b) => b - a));
  });

  it("returns nothing for nonsense or empty input", () => {
    expect(bestBundledMatch("qzxv blorptang")).toBeNull();
    expect(searchBundledFoods("   ")).toEqual([]);
  });
});
