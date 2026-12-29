import "server-only";
import type { Db } from "@/lib/supabase/server";
import type { LookupOutcome } from "./types";

export type LookupKind = "ingredient" | "meal_without_ai" | "barcode";

/** Count where answers came from. Statistics must never break logging, so failures are only reported. */
export async function recordLookups(admin: Db | null, userId: string, kind: LookupKind, outcomes: LookupOutcome[]): Promise<void> {
  if (!admin || outcomes.length === 0) return;
  const { error } = await admin.from("food_lookups").insert(outcomes.map((outcome) => ({ user_id: userId, kind, outcome })));
  if (error) console.error("[library] lookup not counted:", error.message);
}
