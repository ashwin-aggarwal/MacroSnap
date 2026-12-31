import { describe, expect, it } from "vitest";
import { DEFAULT_VIEW, ViewPatchSchema, parseView } from "@/lib/view/settings";

describe("view settings", () => {
  it("keeps the original look when nothing, or nonsense, is stored", () => {
    expect(parseView(null)).toEqual(DEFAULT_VIEW);
    expect(parseView({ paper: "url(evil)", nope: 1, photos: false })).toEqual(DEFAULT_VIEW);
    expect(parseView({ paper: "grid" })).toEqual({ ...DEFAULT_VIEW, paper: "grid" });
  });
  it("accepts only listed options and values", () => {
    expect(ViewPatchSchema.safeParse({ highlighter: "pink" }).success).toBe(true);
    expect(ViewPatchSchema.safeParse({ highlighter: "red;}" }).success).toBe(false);
    expect(ViewPatchSchema.safeParse({ css: "body{}" }).success).toBe(false);
  });
});
