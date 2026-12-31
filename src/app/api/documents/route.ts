import { NextResponse, type NextRequest } from "next/server";
import { addDocument, type DocumentInput } from "@/lib/documents/service";
import { MAX_TEXT } from "@/lib/documents/types";
import { errorResponse, HttpError } from "@/lib/http/errors";
import { rateLimit } from "@/lib/http/ratelimit";
import { MAX_PHOTOS_PER_MEAL, MAX_UPLOAD_BYTES } from "@/lib/images/process";
import { requireApiUser } from "@/lib/user/context";

export const dynamic = "force-dynamic";
// A long menu takes the AI a few minutes to copy out.
export const maxDuration = 300;

/** Read a PDF, photos or pasted text and keep it with the foods it lists. */
export async function POST(req: NextRequest) {
  try {
    const ctx = await requireApiUser();
    const rl = await rateLimit(ctx.admin, `document:${ctx.userId}`, 10, 60);
    if (!rl.ok) throw new HttpError(429, "Too many documents at once. Try again in a minute.", "rate_limited");
    const form = await req.formData();
    const files = form.getAll("files").filter((f): f is File => typeof f !== "string");
    const text = String(form.get("text") ?? "").trim();
    const title = String(form.get("title") ?? "").trim() || null;
    if (files.some((f) => f.size > MAX_UPLOAD_BYTES)) throw new HttpError(413, "That file is too large.", "too_large");
    const buffers = await Promise.all(files.map(async (f) => Buffer.from(await f.arrayBuffer())));
    const pdfs = buffers.filter((b) => b.subarray(0, 1024).includes("%PDF-"));
    if (!pdfs.length && files.some((f) => /\.pdf$/i.test(f.name))) throw new HttpError(400, "That file is not a readable PDF.", "bad_pdf");
    let input: DocumentInput;
    if (pdfs.length) {
      if (buffers.length > 1) throw new HttpError(400, "Add one PDF at a time.", "one_pdf");
      input = { pdf: pdfs[0] };
    } else if (buffers.length) {
      if (buffers.length > MAX_PHOTOS_PER_MEAL) throw new HttpError(400, `At most ${MAX_PHOTOS_PER_MEAL} photos.`, "too_many_photos");
      input = { photos: buffers };
    } else if (text) {
      if (text.length > MAX_TEXT) throw new HttpError(413, `Pasted text can be up to ${MAX_TEXT.toLocaleString("en-US")} characters.`, "too_large");
      input = { text };
    } else throw new HttpError(400, "Add a PDF, photos or some text.", "empty");
    return NextResponse.json({ document: await addDocument(ctx, input, title) }, { status: 201 });
  } catch (err) {
    return errorResponse(err);
  }
}
