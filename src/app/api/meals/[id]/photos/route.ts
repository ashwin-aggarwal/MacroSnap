import { randomUUID } from "node:crypto";
import { NextResponse, type NextRequest } from "next/server";
import { errorResponse, HttpError } from "@/lib/http/errors";
import { MAX_PHOTOS_PER_MEAL, MAX_UPLOAD_BYTES, processUpload } from "@/lib/images/process";
import { getMeal } from "@/lib/meals/service";
import { photoPath, uploadPhoto } from "@/lib/photos/storage";
import { requireApiUser } from "@/lib/user/context";

export const dynamic = "force-dynamic";

/** Add or replace a photo on an existing meal (no re-estimation). */
export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const ctx = await requireApiUser();
    const { id } = await params;
    const meal = await getMeal(ctx.db, ctx.userId, id);
    if (meal.photos.length >= MAX_PHOTOS_PER_MEAL) throw new HttpError(400, `At most ${MAX_PHOTOS_PER_MEAL} photos per meal.`, "too_many_photos");
    const form = await req.formData();
    const file = form.get("photo");
    if (!(file instanceof File)) throw new HttpError(400, "Missing photo", "validation");
    if (file.size > MAX_UPLOAD_BYTES) throw new HttpError(413, "Photo must be under 12 MB.", "too_large");
    const processed = await processUpload(Buffer.from(await file.arrayBuffer()));
    const photoId = randomUUID();
    const path = photoPath(ctx.userId, photoId);
    await uploadPhoto(ctx.db, path, processed.stored);
    const { error } = await ctx.db.from("meal_photos").insert({ id: photoId, user_id: ctx.userId, meal_id: id, storage_path: path, content_type: "image/jpeg", width: processed.storedWidth, height: processed.storedHeight, bytes: processed.stored.length, sha256: processed.sha256, position: meal.photos.length });
    if (error) throw new Error(error.message);
    return NextResponse.json({ meal: await getMeal(ctx.db, ctx.userId, id) }, { status: 201 });
  } catch (err) {
    return errorResponse(err);
  }
}
