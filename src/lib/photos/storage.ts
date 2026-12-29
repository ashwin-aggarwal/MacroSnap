import "server-only";
import type { Db } from "@/lib/supabase/server";

export const PHOTO_BUCKET = "meal-photos";
const SIGNED_URL_TTL_SECONDS = 60 * 30;

export function photoPath(userId: string, photoId: string): string {
  return `${userId}/${photoId}.jpg`;
}

export async function uploadPhoto(db: Db, path: string, data: Buffer): Promise<void> {
  const { error } = await db.storage.from(PHOTO_BUCKET).upload(path, data, { contentType: "image/jpeg", upsert: false, cacheControl: "private, max-age=0" });
  if (error) throw new Error(`Photo upload failed: ${error.message}`);
}

export async function removePhotos(db: Db, paths: string[]): Promise<void> {
  if (paths.length === 0) return;
  const { error } = await db.storage.from(PHOTO_BUCKET).remove(paths);
  if (error) throw new Error(`Photo removal failed: ${error.message}`);
}

/** Remove every stored photo of one user, including files no meal refers to any more. */
export async function removeAllPhotos(db: Db, userId: string): Promise<number> {
  let removed = 0;
  for (;;) {
    const { data, error } = await db.storage.from(PHOTO_BUCKET).list(userId, { limit: 100 });
    if (error) throw new Error(`Photo listing failed: ${error.message}`);
    if (!data?.length) return removed;
    await removePhotos(db, data.map((f) => `${userId}/${f.name}`));
    removed += data.length;
    // A listing that never empties means deletes are being refused; stop instead of looping.
    if (removed > 50_000) throw new Error("Photo removal did not finish");
  }
}

/** Short-lived signed URLs: photos are private and never cached publicly. */
export async function signPhotoUrls(db: Db, paths: string[]): Promise<Map<string, string>> {
  const out = new Map<string, string>();
  if (paths.length === 0) return out;
  const { data, error } = await db.storage.from(PHOTO_BUCKET).createSignedUrls(paths, SIGNED_URL_TTL_SECONDS);
  if (error || !data) return out;
  for (const item of data) {
    if (item.signedUrl && item.path) out.set(item.path, item.signedUrl);
  }
  return out;
}

export async function downloadPhoto(db: Db, path: string): Promise<Buffer | null> {
  const { data, error } = await db.storage.from(PHOTO_BUCKET).download(path);
  if (error || !data) return null;
  return Buffer.from(await data.arrayBuffer());
}
