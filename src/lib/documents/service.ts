import "server-only";
import { randomUUID } from "node:crypto";
import { simpleProviderFor, visionProviderFor } from "@/lib/ai/credentials";
import { DOCUMENT_PROMPT_VERSION, DOCUMENT_SYSTEM_PROMPT } from "@/lib/ai/prompts";
import { AiDocumentSchema, type AiDocument } from "@/lib/ai/schema";
import { AiProviderError, type ImageInput, type PdfInput } from "@/lib/ai/types";
import { HttpError } from "@/lib/http/errors";
import { MAX_PHOTOS_PER_MEAL, processUpload } from "@/lib/images/process";
import { parseServingText } from "@/lib/library/amount";
import { labelRows, labelWarnings, NO_WEIGHT } from "@/lib/library/product";
import { PHOTO_BUCKET, photoPath, removePhotos, signPhotoUrls, uploadPhoto } from "@/lib/photos/storage";
import { createSavedFood, listSavedFoods, type SavedFood } from "@/lib/saved-foods/service";
import type { Database, Json } from "@/lib/supabase/database.types";
import type { Db } from "@/lib/supabase/server";
import { checkInferenceLimits, recordInference } from "@/lib/usage/limits";
import type { UserContext } from "@/lib/user/context";
import { countPdfPages, MAX_PDF_BYTES, MAX_PDF_PAGES } from "./pdf";
import { documentSource, MAX_DOCUMENTS, MAX_TEXT, type DocumentFood, type NutritionDocument } from "./types";

type Row = Database["public"]["Tables"]["nutrition_documents"]["Row"];

const toDocument = (r: Row): NutritionDocument => ({
  id: r.id,
  title: r.title,
  kind: r.kind as NutritionDocument["kind"],
  notes: r.notes,
  body: r.body,
  fileCount: r.file_paths.length,
  foods: r.foods as unknown as DocumentFood[],
  hasMore: r.has_more,
  createdAt: r.created_at,
});

export async function listDocuments(db: Db, userId: string): Promise<NutritionDocument[]> {
  const { data, error } = await db.from("nutrition_documents").select("*").eq("user_id", userId).order("created_at", { ascending: false }).order("id").limit(MAX_DOCUMENTS);
  if (error) throw new Error(error.message);
  return data.map(toDocument);
}

async function row(db: Db, userId: string, id: string): Promise<Row> {
  const { data } = await db.from("nutrition_documents").select("*").eq("id", id).eq("user_id", userId).maybeSingle();
  if (!data) throw new HttpError(404, "Document not found", "not_found");
  return data;
}

/** Links to the original files, good for half an hour. */
export async function documentFiles(db: Db, userId: string, id: string): Promise<string[]> {
  const { file_paths } = await row(db, userId, id);
  const urls = await signPhotoUrls(db, file_paths);
  return file_paths.flatMap((p) => urls.get(p) ?? []);
}

export async function updateDocument(db: Db, userId: string, id: string, patch: { title?: string; notes?: string | null }): Promise<NutritionDocument> {
  await row(db, userId, id);
  const { data, error } = await db.from("nutrition_documents").update(patch).eq("id", id).eq("user_id", userId).select("*").single();
  if (error) throw new Error(error.message);
  return toDocument(data);
}

/** Remove the document and its files. Foods already saved from it stay. */
export async function deleteDocument(db: Db, userId: string, id: string): Promise<void> {
  const { file_paths } = await row(db, userId, id);
  await removePhotos(db, file_paths);
  const { error } = await db.from("nutrition_documents").delete().eq("id", id).eq("user_id", userId);
  if (error) throw new Error(error.message);
}

export type DocumentInput = { pdf: Buffer } | { photos: Buffer[] } | { text: string };

/** What the AI copied, in our units, with a warning on each food whose numbers do not add up. */
export function documentFoods(read: AiDocument): DocumentFood[] {
  return read.foods.flatMap((f) => {
    const nutrients = labelRows(f.nutrients);
    const name = f.name.trim();
    if (!name || Object.keys(nutrients).length === 0) return [];
    const serving = parseServingText(f.serving_size_text);
    // Menus rarely print weights, so a missing one is normal here and not worth a warning.
    const servingLabel = f.serving_size_text?.trim() || "1 serving";
    return [{ name, brand: f.brand?.trim() || null, servingLabel, ...serving, nutrients, warnings: labelWarnings(nutrients, { servingLabel, ...serving }).filter((w) => w !== NO_WEIGHT) }];
  });
}

/** Read a document once and keep it with the foods it lists. No food is added to the library here. */
export async function addDocument(ctx: UserContext, input: DocumentInput, title: string | null): Promise<NutritionDocument> {
  const { count } = await ctx.db.from("nutrition_documents").select("id", { count: "exact", head: true }).eq("user_id", ctx.userId);
  if ((count ?? 0) >= MAX_DOCUMENTS) throw new HttpError(409, `You can keep ${MAX_DOCUMENTS} documents. Delete one you no longer need first.`, "too_many_documents");

  // Copying a PDF or text is easy: the cheapest Claude got 240 of 240 numbers right on a 30-food menu, like the dearest. Photos are harder to read.
  const photos = "photos" in input;
  const provider = await (photos ? visionProviderFor(ctx) : simpleProviderFor(ctx));
  const files: { path: string; data: Buffer; type: string }[] = [];
  let images: ImageInput[] | undefined;
  let pdf: PdfInput | undefined;
  let text = "Copy the foods from this document.";
  if ("pdf" in input) {
    if (input.pdf.length > MAX_PDF_BYTES) throw new HttpError(413, "PDFs can be up to 4 MB.", "too_large");
    const pages = countPdfPages(input.pdf);
    if (pages === null) throw new HttpError(400, "That PDF could not be opened. It may be locked or damaged. Photos of the pages work too.", "bad_pdf");
    if (pages > MAX_PDF_PAGES) throw new HttpError(400, `That PDF has ${pages} pages. Up to ${MAX_PDF_PAGES} can be read at once, which keeps the AI cost small. Split it, or photograph the pages you need.`, "too_many_pages");
    if (!provider.supportsPdf) throw new HttpError(400, "The AI you are using can't open PDFs. Add photos of the pages instead, or choose another AI in Settings.", "no_pdf");
    pdf = { base64: input.pdf.toString("base64") };
    files.push({ path: `${ctx.userId}/${randomUUID()}.pdf`, data: input.pdf, type: "application/pdf" });
  } else if ("photos" in input) {
    if (!provider.supportsImages) throw new HttpError(400, "The AI you are using can't read photos. Paste the text instead, or choose another AI in Settings.", "no_images");
    images = [];
    for (const photo of input.photos.slice(0, MAX_PHOTOS_PER_MEAL)) {
      const { stored } = await processUpload(photo);
      // The larger copy: a chart has smaller print than a plate of food.
      images.push({ base64: stored.toString("base64"), mimeType: "image/jpeg" });
      files.push({ path: photoPath(ctx.userId, randomUUID()), data: stored, type: "image/jpeg" });
    }
  } else {
    text = `${text} It is between the triple quotes.\n"""${input.text.slice(0, MAX_TEXT).replaceAll('"""', '"')}"""`;
  }

  const limits = await checkInferenceLimits(ctx.db, ctx.userId, ctx.timeZone);
  if (!limits.allowed && provider.id !== "mock") throw new HttpError(429, limits.reason ?? "AI request limit reached", "limit_reached");

  const start = Date.now();
  let res;
  try {
    // One try only: a long document is the most expensive thing the app reads.
    res = await provider.structured({ system: DOCUMENT_SYSTEM_PROMPT, text, images, pdf, schema: AiDocumentSchema, schemaName: "food_document", effort: "low", maxOutputTokens: photos ? 16_000 : 24_000, timeoutMs: 240_000, maxRetries: 0 });
  } catch (err) {
    if (ctx.admin) await recordInference(ctx.admin, { userId: ctx.userId, purpose: "label", provider: provider.id, model: provider.model, status: "error", errorCode: err instanceof AiProviderError ? err.code : "unknown", usage: err instanceof AiProviderError ? err.usage : null, latencyMs: Date.now() - start });
    if (err instanceof AiProviderError && err.code === "invalid_response") throw new HttpError(422, "That document could not be read in one go. Try fewer pages or a shorter list.", "unreadable_document");
    throw err;
  }
  if (ctx.admin) await recordInference(ctx.admin, { userId: ctx.userId, purpose: "label", provider: res.provider, model: res.model, status: provider.id === "mock" ? "mock" : "ok", usage: res.usage, latencyMs: res.latencyMs });

  const foods = documentFoods(res.data);
  if (!res.data.readable || foods.length === 0) throw new HttpError(422, "No nutrition numbers were found in that document.", "unreadable_document");

  const stored: string[] = [];
  try {
    for (const f of files) {
      if (f.type === "image/jpeg") await uploadPhoto(ctx.db, f.path, f.data);
      else {
        const { error } = await ctx.db.storage.from(PHOTO_BUCKET).upload(f.path, f.data, { contentType: f.type, cacheControl: "private, max-age=0" });
        if (error) throw new Error(`Document upload failed: ${error.message}`);
      }
      stored.push(f.path);
    }
    const { data, error } = await ctx.db
      .from("nutrition_documents")
      .insert({
        user_id: ctx.userId,
        title: (title?.trim() || res.data.title?.trim() || "Untitled document").slice(0, 120),
        kind: "pdf" in input ? "pdf" : "photos" in input ? "photos" : "text",
        body: "text" in input ? input.text.slice(0, MAX_TEXT) : null,
        file_paths: stored,
        foods: foods as unknown as NonNullable<Json>,
        has_more: res.data.more_foods,
      })
      .select("*")
      .single();
    if (error) throw new Error(error.message);
    return toDocument(data);
  } catch (err) {
    await removePhotos(ctx.db, stored).catch(() => undefined);
    throw err;
  }
}

/** Add the chosen lines to the library. A line that is already there is left alone. */
export async function saveDocumentFoods(db: Db, userId: string, id: string, rows: number[]): Promise<SavedFood[]> {
  const doc = toDocument(await row(db, userId, id));
  const have = new Set((await listSavedFoods(db, userId)).filter((f) => f.sourceDetail.documentId === id).map((f) => f.sourceDetail.row));
  const todo = [...new Set(rows)].filter((r) => doc.foods[r] && !have.has(r));
  const saved: SavedFood[] = [];
  for (let i = 0; i < todo.length; i += 8) {
    saved.push(
      ...(await Promise.all(
        todo.slice(i, i + 8).map((r) => {
          const { warnings, ...food } = doc.foods[r];
          return createSavedFood(db, userId, {
            ...food,
            kind: "food",
            servingsPerRecipe: 1,
            notes: null,
            ingredients: [],
            dataSource: "document",
            sourceDetail: { ...documentSource(doc, r), promptVersion: DOCUMENT_PROMPT_VERSION },
            // Numbers that do not add up need a closer look than a tick in a list.
            verified: warnings.length === 0,
          });
        }),
      )),
    );
  }
  return saved;
}
