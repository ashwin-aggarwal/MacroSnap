import "server-only";
import { z } from "zod";
import { NUTRIENT_KEYS } from "@/lib/nutrients/registry";
import { DateSchema } from "@/lib/http/schemas";
import type { Db } from "@/lib/supabase/server";
import type { Json } from "@/lib/supabase/database.types";
import { DEFAULT_PRESET, PRESETS, WIDGETS, type LayoutWidget, type PresetId, type WidgetConfig } from "./widgets";

const nutrientKey = z.enum(NUTRIENT_KEYS);
const dateSpan = z.object({ start: DateSchema, end: DateSchema }).refine((r) => r.start <= r.end, "The start date must not be after the end date");
export const WidgetConfigSchema = z.object({
  nutrient: nutrientKey.optional(),
  nutrients: z.array(nutrientKey).max(40).optional(),
  days: z.union([z.literal(7), z.literal(14), z.literal(30), z.literal(90)]).optional(),
  chart: z.enum(["line", "bar"]).optional(),
  questionId: z.string().max(64).optional(),
  questionParams: z.record(z.string(), z.string().max(100)).optional(),
  compareDays: z.union([z.literal(7), z.literal(30)]).optional(),
  periodA: dateSpan.optional(),
  periodB: dateSpan.optional(),
  limit: z.number().int().min(1).max(30).optional(),
});

export const LayoutWidgetSchema = z.object({
  id: z.string().uuid().optional(),
  type: z.enum(Object.keys(WIDGETS) as [keyof typeof WIDGETS, ...(keyof typeof WIDGETS)[]]),
  position: z.number().int().min(0).max(200),
  size: z.enum(["small", "medium", "large", "full"]),
  config: WidgetConfigSchema.default({}),
  hidden: z.boolean().default(false),
});

export const LayoutSchema = z.object({ widgets: z.array(LayoutWidgetSchema).max(60) });

export interface DashboardLayout {
  id: string;
  name: string;
  preset: string | null;
  widgets: LayoutWidget[];
}

async function activeLayoutId(db: Db, userId: string): Promise<string | null> {
  const { data, error } = await db.from("dashboard_layouts").select("id").eq("user_id", userId).eq("is_active", true).maybeSingle();
  if (error) throw new Error(`Dashboard lookup failed: ${error.message}`);
  return data?.id ?? null;
}

export async function getLayout(db: Db, userId: string): Promise<DashboardLayout> {
  // Use the id the database returns: Next.js memoizes identical reads within a render, so looking it up again would still say "none".
  const id = (await activeLayoutId(db, userId)) ?? (await replaceDashboard(db, DEFAULT_PRESET, presetWidgets(DEFAULT_PRESET), true));
  const { data: layout } = await db.from("dashboard_layouts").select("id, name, preset").eq("id", id).single();
  const { data: widgets } = await db.from("dashboard_widgets").select("*").eq("layout_id", id).order("position");
  return {
    id: layout!.id,
    name: layout!.name,
    preset: layout!.preset,
    widgets: (widgets ?? []).map((w) => ({
      id: w.id,
      type: w.widget_type as LayoutWidget["type"],
      position: w.position,
      size: w.size as LayoutWidget["size"],
      config: (WidgetConfigSchema.safeParse(w.config).data ?? {}) as WidgetConfig,
      hidden: w.hidden,
    })),
  };
}

type WidgetPayload = { type: string; size: string; config: unknown; hidden: boolean };

/** Atomic in the database: a failure leaves the previous dashboard untouched. */
async function replaceDashboard(db: Db, preset: string | null, widgets: WidgetPayload[], onlyIfMissing = false): Promise<string> {
  // The generated types mark p_preset as non-null, but the function accepts null for a custom layout.
  const { data, error } = await db.rpc("replace_dashboard", { p_preset: preset as string, p_widgets: widgets as unknown as NonNullable<Json>, p_only_if_missing: onlyIfMissing });
  if (error) throw new Error(error.message);
  return data;
}

function presetWidgets(presetId: PresetId): WidgetPayload[] {
  return PRESETS[presetId].widgets.map((w) => ({
    type: w.type,
    size: w.size ?? WIDGETS[w.type].defaultSize,
    config: { ...WIDGETS[w.type].defaultConfig, ...(w.config ?? {}) },
    hidden: false,
  }));
}

/** Replace the whole widget set (reorder, resize, add, remove, hide). */
export async function saveLayout(db: Db, userId: string, widgets: z.infer<typeof LayoutWidgetSchema>[]): Promise<DashboardLayout> {
  await replaceDashboard(db, null, widgets);
  return getLayout(db, userId);
}

export async function applyPreset(db: Db, userId: string, presetId: PresetId): Promise<DashboardLayout> {
  await replaceDashboard(db, presetId, presetWidgets(presetId));
  return getLayout(db, userId);
}

/** Append one widget (used for pinning insights and quick "add widget"). */
export async function addWidget(db: Db, userId: string, widget: Omit<z.infer<typeof LayoutWidgetSchema>, "position" | "id">): Promise<DashboardLayout> {
  const layout = await getLayout(db, userId);
  const { error } = await db.from("dashboard_widgets").insert({
    layout_id: layout.id,
    user_id: userId,
    widget_type: widget.type,
    position: layout.widgets.length,
    size: widget.size,
    config: widget.config as NonNullable<Json>,
    hidden: widget.hidden ?? false,
  });
  if (error) throw new Error(error.message);
  return getLayout(db, userId);
}
