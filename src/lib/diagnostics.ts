import "server-only";
import { statusFor, visionProviderFor } from "@/lib/ai/credentials";
import { buildProvider } from "@/lib/ai/registry";
import { env } from "@/lib/env";
import { BUNDLED } from "@/lib/food-db/bundled";
import { PHOTO_BUCKET } from "@/lib/photos/storage";
import type { UserContext } from "@/lib/user/context";

export interface DiagnosticItem {
  key: string;
  label: string;
  status: "ok" | "warn" | "error" | "off";
  detail: string;
}

/** Connectivity and configuration checks. Never includes secret values. */
export async function runDiagnostics(ctx: UserContext, opts: { probeAi?: boolean } = {}): Promise<DiagnosticItem[]> {
  const items: DiagnosticItem[] = [];
  const e = env();
  items.push({ key: "auth", label: "Authentication", status: "ok", detail: `Signed in${ctx.email ? ` as ${ctx.email}` : ""}. Allow-list ${e.ALLOWED_EMAILS ? "active" : "not set (any existing auth user may sign in)"}.` });

  const { error: dbErr, count } = await ctx.db.from("nutrients").select("key", { count: "exact", head: true });
  items.push(dbErr ? { key: "db", label: "Database", status: "error", detail: dbErr.message } : { key: "db", label: "Database", status: count && count > 0 ? "ok" : "warn", detail: count ? `Connected. ${count} nutrients in the registry.` : "Connected, but the reference data migration has not been applied." });

  const { count: foodCount } = await ctx.db.from("food_references").select("id", { count: "exact", head: true });
  items.push({ key: "foods", label: "Nutrition database", status: foodCount ? "ok" : "warn", detail: `${foodCount ?? 0} reference foods in the database; ${BUNDLED.foods.length} bundled (USDA, version ${BUNDLED.version}). USDA API key ${e.USDA_FDC_API_KEY ? "configured" : "not set (optional)"}.` });

  const { data: files, error: stErr } = await ctx.db.storage.from(PHOTO_BUCKET).list(ctx.userId, { limit: 1 });
  items.push(stErr ? { key: "storage", label: "Photo storage", status: "error", detail: stErr.message } : { key: "storage", label: "Photo storage", status: "ok", detail: `Private bucket "${PHOTO_BUCKET}" reachable${files ? "" : ""}.` });

  items.push({ key: "service_role", label: "Server service role", status: ctx.admin ? "ok" : "warn", detail: ctx.admin ? "Configured (usage tracking, Shortcuts and MCP enabled)." : "SUPABASE_SERVICE_ROLE_KEY not set: usage records, Shortcut tokens and MCP are disabled." });

  const ps = await statusFor(ctx);
  for (const p of [ps.vision, ps.summary]) {
    const label = p.purpose === "vision" ? "Vision inference" : "Summary inference";
    if (p.provider === "none") {
      items.push({ key: p.purpose, label, status: "off", detail: "Off. Deterministic summaries are used." });
      continue;
    }
    if (!p.configured) {
      items.push({ key: p.purpose, label, status: "error", detail: `${p.provider}: ${p.problem}` });
      continue;
    }
    let detail = `${p.provider} / ${p.model}${p.isMock ? " (mock: no real inference, results are labelled)" : ""}.`;
    let status: DiagnosticItem["status"] = p.isMock ? "warn" : "ok";
    if (opts.probeAi && !p.isMock) {
      try {
        const provider = p.purpose === "vision" ? await visionProviderFor(ctx) : buildProvider(p.provider, p.model ?? undefined);
        const h = await provider.healthCheck();
        detail += ` ${h.message}`;
        status = h.ok ? "ok" : "error";
      } catch (err) {
        detail += ` ${err instanceof Error ? err.message : "health check failed"}`;
        status = "error";
      }
    }
    items.push({ key: p.purpose, label, status, detail });
  }
  items.push({ key: "mcp", label: "MCP integration", status: e.MCP_ENABLED === "true" ? "ok" : "off", detail: e.MCP_ENABLED === "true" ? "Enabled at /api/mcp (token auth)." : "Off (MCP_ENABLED=false)." });
  items.push({ key: "cron", label: "Daily maintenance", status: e.CRON_SECRET ? "ok" : "warn", detail: e.CRON_SECRET ? "CRON_SECRET set; Vercel cron can call /api/cron/daily." : "CRON_SECRET not set; deleted-meal purge and keep-alive run only when triggered manually." });
  return items;
}
