import { readFileSync } from "node:fs";
import { describe, it, expect } from "vitest";
import sharp from "sharp";
import { ImageValidationError, processUpload } from "@/lib/images/process";

describe("processUpload", () => {
  it("produces bounded JPEG copies with a hash", async () => {
    // Noise, so the two output sizes are meaningfully different.
    const tile = await sharp({ create: { width: 750, height: 500, channels: 3, background: "#888", noise: { type: "gaussian", mean: 128, sigma: 40 } } }).png().toBuffer();
    const png = await sharp(tile).resize(3000, 2000, { kernel: "nearest" }).png().toBuffer();
    const out = await processUpload(png);
    const stored = await sharp(out.stored).metadata();
    const inference = await sharp(out.inference).metadata();
    expect(stored).toMatchObject({ format: "jpeg", width: 1600 });
    expect(out).toMatchObject({ storedWidth: 1600, storedHeight: 1067, originalMime: "image/png" });
    expect(inference).toMatchObject({ format: "jpeg", width: 1024 });
    expect(out.inference.length).toBeLessThan(out.stored.length);
    expect(out.sha256).toMatch(/^[0-9a-f]{64}$/);
  }, 30_000);

  it("rejects non-images", async () => {
    await expect(processUpload(Buffer.from("definitely not an image"))).rejects.toBeInstanceOf(ImageValidationError);
    await expect(processUpload(Buffer.alloc(0))).rejects.toBeInstanceOf(ImageValidationError);
  });

  it("converts an iPhone HEIC photo and strips its metadata", async () => {
    const out = await processUpload(readFileSync(new URL("../fixtures/meal.heic", import.meta.url)));
    const meta = await sharp(out.stored).metadata();
    expect(meta).toMatchObject({ format: "jpeg", width: 320, height: 240 });
    expect(meta.exif).toBeUndefined();
  }, 30_000);
});
