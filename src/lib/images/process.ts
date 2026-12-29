import "server-only";
import { createHash } from "node:crypto";
import sharp, { type Metadata } from "sharp";

export const MAX_UPLOAD_BYTES = 12 * 1024 * 1024;
export const MAX_PHOTOS_PER_MEAL = 4;
const MIN_DIMENSION = 64;
const MAX_DIMENSION = 12000;

export type SupportedMime = "image/jpeg" | "image/png" | "image/webp" | "image/heic" | "image/heif";

export interface ProcessedImage {
  /** Stored version: JPEG, metadata stripped, long edge <= 1600px. */
  stored: Buffer;
  storedWidth: number;
  storedHeight: number;
  /** Inference version: JPEG, long edge <= 1024px, moderate quality. */
  inference: Buffer;
  sha256: string;
  originalMime: SupportedMime;
}

export class ImageValidationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "ImageValidationError";
  }
}

/** Detect the real file type from magic bytes (the declared MIME type is untrusted). */
export function sniffImageType(buf: Buffer): SupportedMime | null {
  if (buf.length < 12) return null;
  if (buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) return "image/jpeg";
  if (buf.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return "image/png";
  if (buf.subarray(0, 4).toString("ascii") === "RIFF" && buf.subarray(8, 12).toString("ascii") === "WEBP") return "image/webp";
  if (buf.subarray(4, 8).toString("ascii") === "ftyp") {
    const brand = buf.subarray(8, 12).toString("ascii");
    if (["heic", "heix", "hevc", "hevx", "mif1", "msf1"].includes(brand)) return brand.startsWith("he") ? "image/heic" : "image/heif";
  }
  return null;
}

async function heicToJpeg(buf: Buffer): Promise<Buffer> {
  // sharp's prebuilt binaries do not include HEIC decoding; heic-convert (libheif in WebAssembly) does.
  const convert = (await import("heic-convert")).default;
  const out = await convert({ buffer: new Uint8Array(buf), format: "JPEG", quality: 0.9 });
  return Buffer.from(out);
}

/**
 * Validate and normalise an upload: checks the signature and dimensions,
 * converts HEIC, auto-rotates, strips all metadata (including location),
 * and produces a storage copy and a smaller inference copy.
 */
export async function processUpload(input: Buffer): Promise<ProcessedImage> {
  if (input.length === 0) throw new ImageValidationError("Empty file.");
  if (input.length > MAX_UPLOAD_BYTES) throw new ImageValidationError("Image is larger than 12 MB.");
  const mime = sniffImageType(input);
  if (!mime) throw new ImageValidationError("Unsupported image format. Use JPEG, PNG, WebP or HEIC.");

  let source = input;
  if (mime === "image/heic" || mime === "image/heif") {
    try {
      source = await heicToJpeg(input);
    } catch {
      throw new ImageValidationError("Could not decode this HEIC photo. Try sharing it as JPEG.");
    }
  }

  let meta: Metadata;
  try {
    meta = await sharp(source, { limitInputPixels: MAX_DIMENSION * MAX_DIMENSION }).metadata();
  } catch {
    throw new ImageValidationError("The file is not a readable image.");
  }
  if (!meta.width || !meta.height || meta.width < MIN_DIMENSION || meta.height < MIN_DIMENSION) {
    throw new ImageValidationError("Image is too small to analyse.");
  }
  if (meta.width > MAX_DIMENSION || meta.height > MAX_DIMENSION) throw new ImageValidationError("Image dimensions are too large.");

  const base = sharp(source, { limitInputPixels: MAX_DIMENSION * MAX_DIMENSION }).rotate(); // rotate() applies EXIF orientation, then metadata is dropped
  const storedSharp = base.clone().resize({ width: 1600, height: 1600, fit: "inside", withoutEnlargement: true }).jpeg({ quality: 85, mozjpeg: true });
  const stored = await storedSharp.toBuffer({ resolveWithObject: true });
  const inference = await base
    .clone()
    .resize({ width: 1024, height: 1024, fit: "inside", withoutEnlargement: true })
    .jpeg({ quality: 78, mozjpeg: true })
    .toBuffer();

  return {
    stored: stored.data,
    storedWidth: stored.info.width,
    storedHeight: stored.info.height,
    inference,
    sha256: createHash("sha256").update(stored.data).digest("hex"),
    originalMime: mime,
  };
}
