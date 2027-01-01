import "server-only";
import { HttpError } from "@/lib/http/errors";
import { MAX_PHOTOS_PER_MEAL, MAX_UPLOAD_BYTES, sniffImageType } from "@/lib/images/process";

/**
 * Reads the photo and note from a Shortcut request. Shortcuts is easy to set up
 * slightly differently, so this accepts multipart or URL-encoded forms, JSON,
 * a raw image body or plain text. Images are recognised by their bytes, not by
 * the field name or declared type, and may also arrive as base64 text.
 */
export interface ShortcutInput {
  photos: Buffer[];
  note: string;
  /** What arrived (names, kinds and sizes, never values), for error messages. */
  received: string;
}

const NOTE_KEYS = ["note", "context", "text"];

function fromBase64(value: string): Buffer | null {
  const body = value.replace(/^\s*data:[^,]*,/, "").replace(/\s+/g, "");
  if (body.length < 100 || !/^[A-Za-z0-9+/_-]+={0,2}$/.test(body)) return null;
  const buf = Buffer.from(body, "base64");
  return sniffImageType(buf) ? buf : null;
}

export async function readShortcutInput(req: Request): Promise<ShortcutInput> {
  const header = req.headers.get("content-type") ?? "";
  const type = header.split(";")[0].trim().toLowerCase();
  const photos: Buffer[] = [];
  const notes = new Map<string, string>();
  const seen: string[] = [];

  const addPhoto = (buf: Buffer) => {
    if (buf.length > MAX_UPLOAD_BYTES) throw new HttpError(413, "Photo too large (12 MB max)", "too_large");
    if (buf.length && photos.length < MAX_PHOTOS_PER_MEAL) photos.push(buf);
  };
  const addText = (key: string, value: string) => {
    const image = fromBase64(value);
    if (image) addPhoto(image);
    else if (NOTE_KEYS.includes(key) && value.trim()) notes.set(key, value);
  };
  const addBytes = (key: string, buf: Buffer) => {
    // A note sent as a text file is still a note. Anything else goes on to image validation.
    if (NOTE_KEYS.includes(key) && !sniffImageType(buf)) addText(key, buf.toString("utf8"));
    else addPhoto(buf);
  };

  if (type === "multipart/form-data" || type === "application/x-www-form-urlencoded") {
    const form = await req.formData().catch(() => {
      throw new HttpError(400, "The form data could not be read.", "bad_form");
    });
    for (const [k, v] of form.entries()) {
      const key = k.trim().toLowerCase();
      seen.push(`${k.slice(0, 30)} (${typeof v === "string" ? `text, ${v.length} characters` : `file, ${v.size} bytes`})`);
      if (typeof v === "string") addText(key, v);
      else if (v.size > MAX_UPLOAD_BYTES) throw new HttpError(413, "Photo too large (12 MB max)", "too_large");
      else addBytes(key, Buffer.from(await v.arrayBuffer()));
    }
  } else {
    const buf = Buffer.from(await req.arrayBuffer());
    if (buf.length) seen.push(`a body of ${buf.length} bytes`);
    if (sniffImageType(buf) || type.startsWith("image/")) {
      addPhoto(buf);
      addText("note", req.headers.get("x-note") ?? "");
    } else if (type === "application/json") {
      let body: unknown;
      try {
        body = JSON.parse(buf.toString("utf8"));
      } catch {
        throw new HttpError(400, "The JSON could not be read.", "bad_json");
      }
      for (const [k, v] of Object.entries(body && typeof body === "object" ? body : {})) {
        for (const item of Array.isArray(v) ? v : [v]) if (typeof item === "string") addText(k.trim().toLowerCase(), item);
      }
    } else if (type === "text/plain") {
      addText("note", buf.toString("utf8"));
    } else {
      addPhoto(buf); // unlabelled bytes: let image validation say what is wrong
    }
  }

  const note = (NOTE_KEYS.map((k) => notes.get(k)).find(Boolean) ?? "").trim().slice(0, 1000);
  return { photos, note, received: `${type || "no content type"} with ${seen.slice(0, 8).join(", ") || "nothing in it"}` };
}

/** Token from the Authorization header. The word "Bearer" is easy to miss when building a Shortcut by hand, so it is optional. */
export function readShortcutToken(header: string | null): string | null {
  return (header ?? "").trim().replace(/^bearer\b[\s:]*/i, "").trim() || null;
}
