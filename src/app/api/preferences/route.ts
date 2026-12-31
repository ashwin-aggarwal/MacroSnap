import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { errorResponse } from "@/lib/http/errors";
import { NutrientKeySchema } from "@/lib/http/schemas";
import { requireApiUser } from "@/lib/user/context";
import { parseView, ViewPatchSchema } from "@/lib/view/settings";

export const dynamic = "force-dynamic";

const Patch = z.object({
  theme: z.enum(["light", "dark", "system"]).optional(),
  review_before_save: z.boolean().optional(),
  summary_mode: z.enum(["deterministic", "local", "cloud"]).optional(),
  cloud_summaries_opt_in: z.boolean().optional(),
  local_ai_model: z.string().max(80).nullable().optional(),
  enabled_nutrients: z.array(NutrientKeySchema).max(40).optional(),
  reference_system: z.enum(["fda_dv_2024"]).optional(),
  custom_targets: z.partialRecord(NutrientKeySchema, z.number().positive().max(100000)).optional(),
  show_calories: z.boolean().optional(),
  daily_request_limit: z.number().int().min(0).max(1000).optional(),
  monthly_spend_limit_usd: z.number().min(0).max(1000).optional(),
  meal_type_boundaries: z.partialRecord(z.enum(["breakfast", "lunch", "dinner", "snack"]), z.string().regex(/^\d{2}:\d{2}$/)).optional(),
  view_settings: ViewPatchSchema.optional(),
});

export async function GET() {
  try {
    const ctx = await requireApiUser();
    return NextResponse.json({ preferences: ctx.prefs, profile: { timezone: ctx.profile.timezone, display_name: ctx.profile.display_name, onboarding_completed: ctx.profile.onboarding_completed } });
  } catch (err) {
    return errorResponse(err);
  }
}

export async function PATCH(req: NextRequest) {
  try {
    const ctx = await requireApiUser();
    const { view_settings, ...body } = Patch.parse(await req.json());
    // Only the options that were sent change; the rest stay as they are.
    const view = view_settings && { view_settings: { ...parseView(ctx.prefs.view_settings), ...view_settings } };
    const { data, error } = await ctx.db.from("user_preferences").update({ ...body, ...view }).eq("user_id", ctx.userId).select("*").single();
    if (error) throw new Error(error.message);
    return NextResponse.json({ preferences: data });
  } catch (err) {
    return errorResponse(err);
  }
}
