import { NextResponse, type NextRequest } from "next/server";
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { WebStandardStreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/webStandardStreamableHttp.js";
import { z } from "zod";
import { questionContext } from "@/lib/analytics/ask";
import { QUESTIONS, runQuestion } from "@/lib/analytics/questions";
import { isNutrientKey } from "@/lib/nutrients/registry";
import { env } from "@/lib/env";
import { rateLimit } from "@/lib/http/ratelimit";
import { correctMeal, logMeal } from "@/lib/meals/log";
import { getMeal, listMeals, updateMeal } from "@/lib/meals/service";
import { resolveToken } from "@/lib/shortcuts/tokens";
import { getSummary } from "@/lib/summaries/service";
import { createSupabaseAdminClient } from "@/lib/supabase/server";
import { contextForUserId, type UserContext } from "@/lib/user/context";
import { macroLine } from "@/lib/format";

export const dynamic = "force-dynamic";
export const maxDuration = 120;

/**
 * Optional remote MCP server (Streamable HTTP, stateless). Enabled with
 * MCP_ENABLED=true. Authenticated with the same revocable bearer tokens as the
 * iPhone Shortcut (Settings > iPhone Shortcut). Tools only expose the caller's
 * own journal through the deterministic engine; no raw SQL, no other users.
 */
function buildServer(ctx: UserContext): McpServer {
  const server = new McpServer({ name: "macrosnap", version: "1.0.0" });
  const text = (t: string) => ({ content: [{ type: "text" as const, text: t }] });

  server.registerTool(
    "log_meal_text",
    { title: "Log a meal from text", description: "Log a meal from a short description (no photo). Returns the saved estimate.", inputSchema: { description: z.string().min(2).max(1000), meal_type: z.enum(["breakfast", "lunch", "dinner", "snack", "other"]).optional() } },
    async ({ description, meal_type }) => {
      const res = await logMeal(ctx, { photos: [], context: description, eatenAt: null, mealType: meal_type ?? null, source: "mcp", review: false });
      if (res.kind !== "saved") return text("Review mode returned a preview; nothing saved.");
      return text(`Saved "${res.meal.title}" (${macroLine(res.meal.totals)}).${res.clarifyingQuestion ? ` Question: ${res.clarifyingQuestion}` : ""}${res.isMock ? " [mock estimate]" : ""} Meal id ${res.meal.id}.`);
    },
  );

  server.registerTool(
    "list_meals",
    { title: "List meals", description: "List meals between two dates (YYYY-MM-DD, inclusive, in the user's time zone).", inputSchema: { start: z.string().regex(/^\d{4}-\d{2}-\d{2}$/), end: z.string().regex(/^\d{4}-\d{2}-\d{2}$/), meal_type: z.enum(["breakfast", "lunch", "dinner", "snack", "other"]).optional() } },
    async ({ start, end, meal_type }) => {
      const meals = await listMeals(ctx.db, ctx.userId, { startDate: start, endDate: end, mealType: meal_type, limit: 200 });
      if (!meals.length) return text("No meals logged in that range.");
      return text(meals.map((m) => `${m.localDate} ${m.localTime} ${m.mealType ?? ""} "${m.title}" (${macroLine(m.totals)})${m.reviewStatus === "unreviewed" ? " [unreviewed]" : ""} id=${m.id}`).join("\n"));
    },
  );

  server.registerTool(
    "get_meal",
    { title: "Get a meal", description: "Full detail of one meal: ingredients, provenance, totals.", inputSchema: { meal_id: z.string().uuid() } },
    async ({ meal_id }) => {
      const m = await getMeal(ctx.db, ctx.userId, meal_id);
      return text(JSON.stringify({ id: m.id, title: m.title, date: m.localDate, time: m.localTime, mealType: m.mealType, totals: m.totals, ingredients: m.ingredients.map((i) => ({ name: i.name, grams: i.grams, included: i.included, source: i.foodReferenceId ? "database" : "ai", match: i.foodDescription })), assumptions: m.estimation.assumptions }, null, 2));
    },
  );

  server.registerTool(
    "edit_meal",
    {
      title: "Edit a meal",
      description: "Correct an existing meal in plain words (for example: it was two eggs, remove the cheese, I ate half) and/or change its title, notes or meal type. Updates the meal in place.",
      inputSchema: { meal_id: z.string().uuid(), correction: z.string().min(2).max(500).optional(), title: z.string().min(1).max(120).optional(), notes: z.string().max(1000).optional(), meal_type: z.enum(["breakfast", "lunch", "dinner", "snack", "other"]).optional() },
    },
    async ({ meal_id, correction, title, notes, meal_type }) => {
      if (!correction && title === undefined && notes === undefined && !meal_type) return text("Nothing to change. Provide a correction, title, notes or meal type.");
      let meal = await getMeal(ctx.db, ctx.userId, meal_id);
      if (correction) meal = (await correctMeal(ctx, meal_id, correction)).meal;
      if (title !== undefined || notes !== undefined || meal_type) meal = await updateMeal(ctx.db, ctx.userId, meal_id, { title, notes, mealType: meal_type });
      return text(`Updated "${meal.title}" (${macroLine(meal.totals)}).`);
    },
  );

  server.registerTool(
    "get_summary",
    { title: "Get a summary", description: "Daily, weekly or monthly summary grounded in computed stats.", inputSchema: { kind: z.enum(["daily", "weekly", "monthly"]), date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional() } },
    async ({ kind, date }) => {
      const s = await getSummary(ctx.db, ctx.admin, { userId: ctx.userId, kind, date: date ?? ctx.today, today: ctx.today, mode: "deterministic", options: { referenceSystem: ctx.prefs.reference_system, customTargets: ctx.customTargets, enabledNutrients: ctx.enabledNutrients, showCalories: ctx.prefs.show_calories }, timeZone: ctx.timeZone, dataRevision: ctx.profile.data_revision });
      return text(`${s.range.start} to ${s.range.end}\n${s.text}`);
    },
  );

  server.registerTool(
    "ask_question",
    { title: "Ask a predefined question", description: `Run one of the deterministic journal questions. Ids: ${QUESTIONS.map((q) => q.id).join(", ")}.`, inputSchema: { question_id: z.string(), nutrient: z.string().optional(), meal_type: z.enum(["breakfast", "lunch", "dinner", "snack", "other"]).optional(), date: z.string().optional(), food: z.string().optional() } },
    async ({ question_id, nutrient, meal_type, date, food }) => {
      const qctx = await questionContext(ctx);
      const a = runQuestion(question_id, qctx, { nutrient: nutrient && isNutrientKey(nutrient) ? nutrient : undefined, mealType: meal_type, date, food });
      if (!a) return text("Unknown question id.");
      return text(`${a.question}\n${a.headline}\n${a.detail ?? ""}\n${a.evidence.map((e) => `- ${e.label}: ${e.value}`).join("\n")}\nData note: ${a.dataNote}`);
    },
  );
  return server;
}

async function handle(req: NextRequest): Promise<Response> {
  if (env().MCP_ENABLED !== "true") return NextResponse.json({ error: "MCP is disabled (MCP_ENABLED)" }, { status: 404 });
  const ip = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ?? "unknown";
  const admin = createSupabaseAdminClient();
  if (!(await rateLimit(admin, `mcp:${ip}`, 60, 60)).ok) return NextResponse.json({ error: "rate limited" }, { status: 429 });
  const auth = req.headers.get("authorization") ?? "";
  const token = auth.toLowerCase().startsWith("bearer ") ? auth.slice(7).trim() : null;
  const cred = await resolveToken(admin, token);
  if (!cred) return NextResponse.json({ error: "unauthorized" }, { status: 401, headers: { "WWW-Authenticate": 'Bearer realm="macrosnap"' } });
  const ctx = await contextForUserId(admin, cred.userId);
  const server = buildServer(ctx);
  const transport = new WebStandardStreamableHTTPServerTransport({
    sessionIdGenerator: undefined,
    // One complete JSON reply per request: a stream would be cut off when the transport closes below.
    enableJsonResponse: true,
  });
  await server.connect(transport);
  try {
    return await transport.handleRequest(req);
  } finally {
    void transport.close();
  }
}

export { handle as GET, handle as POST, handle as DELETE };
