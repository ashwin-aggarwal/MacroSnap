import { NextResponse, type NextRequest } from "next/server";
import { env } from "@/lib/env";
import { createSupabaseAdminClient } from "@/lib/supabase/server";
import { PHOTO_BUCKET } from "@/lib/photos/storage";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

/**
 * Daily maintenance, called by Vercel Cron (once a day on Hobby):
 * - purge meals soft-deleted more than 7 days ago (and their photos)
 * - delete orphaned photos older than 1 day
 * - expire idempotency records
 * - touch the database so a Supabase Free project sees activity
 * No AI calls are made here.
 */
export async function GET(req: NextRequest) {
  const secret = env().CRON_SECRET;
  const auth = req.headers.get("authorization");
  if (!secret || auth !== `Bearer ${secret}`) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  const admin = createSupabaseAdminClient();
  const weekAgo = new Date(Date.now() - 7 * 86400_000).toISOString();
  const dayAgo = new Date(Date.now() - 86400_000).toISOString();

  const { data: dead } = await admin.from("meals").select("id").lte("deleted_at", weekAgo).not("deleted_at", "is", null).limit(500);
  const deadIds = (dead ?? []).map((m) => m.id);
  let purgedPhotos = 0;
  if (deadIds.length) {
    const { data: photos } = await admin.from("meal_photos").select("storage_path").in("meal_id", deadIds);
    const paths = (photos ?? []).map((p) => p.storage_path);
    if (paths.length) await admin.storage.from(PHOTO_BUCKET).remove(paths);
    purgedPhotos += paths.length;
    await admin.from("meals").delete().in("id", deadIds);
  }
  const { data: orphans } = await admin.from("meal_photos").select("id, storage_path").is("meal_id", null).lte("created_at", dayAgo).limit(500);
  if (orphans?.length) {
    await admin.storage.from(PHOTO_BUCKET).remove(orphans.map((o) => o.storage_path));
    await admin.from("meal_photos").delete().in("id", orphans.map((o) => o.id));
    purgedPhotos += orphans.length;
  }
  await admin.from("idempotency_records").delete().lte("created_at", dayAgo);
  await admin.from("rate_limits").delete().lte("window_start", dayAgo);
  const { count } = await admin.from("profiles").select("id", { count: "exact", head: true });
  return NextResponse.json({ ok: true, purgedMeals: deadIds.length, purgedPhotos, orphanPhotos: orphans?.length ?? 0, profiles: count ?? 0, ranAt: new Date().toISOString() });
}
