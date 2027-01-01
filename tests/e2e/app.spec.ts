import { expect, test } from "@playwright/test";
import { countPhotos, createThrowawayUser, ensureUser, login, resetUserData, setOnboarded, userExists } from "./helpers";
import { join } from "node:path";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import sharp from "sharp";

const shots = join(__dirname, "../../docs/screenshots/");
let userId = "";
let photoPath = "";

test.beforeAll(async () => {
  userId = await ensureUser();
  await resetUserData(userId);
  mkdirSync(shots, { recursive: true });
  photoPath = join(shots, `.e2e-plate-${test.info().project.name}.jpg`);
  const jpeg = await sharp({ create: { width: 1200, height: 900, channels: 3, background: { r: 200, g: 170, b: 120 } } }).jpeg().toBuffer();
  writeFileSync(photoPath, jpeg);
});

test.describe.configure({ mode: "default" });

test("login, empty dashboard, and shell", async ({ page }, info) => {
  await login(page);
  await expect(page).toHaveURL(/\/$/);
  await expect(page.getByText("MacroSnap").first()).toBeVisible();
  await expect(page.getByTestId("dashboard-customize")).toBeVisible();
  await page.screenshot({ path: `${shots}${info.project.name}-dashboard-empty.png`, fullPage: true });
});

test("log a text-only meal with the mock provider", async ({ page }, info) => {
  await login(page);
  await page.goto("/log");
  await page.getByTestId("log-mode-text").click();
  await page.getByTestId("log-context").fill("two scrambled eggs and toast");
  await page.getByTestId("log-submit").click();
  await expect(page.getByTestId("log-result")).toBeVisible({ timeout: 60_000 });
  await expect(page.getByTestId("log-result")).toContainText(/egg/i);
  await page.screenshot({ path: `${shots}${info.project.name}-log-saved.png`, fullPage: true });
});

test("log a photo meal with review-before-save", async ({ page }, info) => {
  await login(page);
  await page.goto("/log");
  await page.getByTestId("log-photo-input").setInputFiles(photoPath);
  await page.getByTestId("log-context").fill("chicken rice bowl");
  const review = page.getByLabel(/review before saving/i);
  if (await review.count()) await review.check();
  await page.getByTestId("log-submit").click();
  await expect(page.getByTestId("log-preview-save")).toBeVisible({ timeout: 60_000 });
  await page.screenshot({ path: `${shots}${info.project.name}-log-preview.png`, fullPage: true });
  await page.getByTestId("log-preview-save").click();
  await page.waitForURL(/\/meals\//, { timeout: 30_000 });
  await expect(page.getByTestId("meal-title")).toBeVisible();
  await page.screenshot({ path: `${shots}${info.project.name}-meal-detail.png`, fullPage: true });
});

test("correct a meal with words, then undo-delete", async ({ page }) => {
  await login(page);
  await page.goto("/journal");
  const card = page.getByTestId("meal-card").first();
  await expect(card).toBeVisible();
  await card.click();
  await page.waitForURL(/\/meals\//);
  await page.getByTestId("meal-correct-input").fill("only half of it");
  await page.getByTestId("meal-correct-submit").click();
  await expect(page.getByText(/half|0\.5|×0\.5/i).first()).toBeVisible({ timeout: 30_000 });
  await page.getByTestId("meal-delete").click();
  const confirm = page.getByTestId("meal-delete-confirm");
  if (await confirm.count()) await confirm.click();
  await page.waitForURL(/\/journal/, { timeout: 30_000 });
  await expect(page.getByText(/deleted/i).first()).toBeVisible();
});

test("journal, insights, saved, settings, usage, setup render", async ({ page }, info) => {
  await login(page);
  for (const path of ["/journal", "/journal?view=week", "/insights", "/saved", "/settings", "/usage", "/setup"]) {
    const res = await page.goto(path);
    expect(res?.status(), path).toBeLessThan(400);
    await expect(page.locator("main")).toBeVisible();
    const name = path.replace(/[^a-z]+/g, "-").replace(/^-|-$/g, "") || "home";
    await page.screenshot({ path: `${shots}${info.project.name}-${name}.png`, fullPage: true });
  }
});

test("insights: run a question and pin it", async ({ page }) => {
  await login(page);
  await page.goto("/insights");
  await page.getByTestId("question-most_eaten_week").click();
  await expect(page.getByTestId("insights-answer")).toBeVisible({ timeout: 30_000 });
  await page.getByTestId("insights-pin").click();
  await expect(page.getByText("Pinned to your dashboard.")).toBeVisible();
  await page.goto("/");
  await expect(page.getByTestId("widget-pinned_question").first()).toBeVisible();
});

test("dashboard customize: add a widget and save", async ({ page }, info) => {
  await login(page);
  await page.goto("/");
  await page.getByTestId("dashboard-customize").click();
  await page.getByTestId("dashboard-add-widget").click();
  await page.getByRole("button", { name: "Add Food variety" }).click();
  await page.getByTestId("dashboard-save").click();
  await expect(page.getByTestId("widget-food_variety").first()).toBeVisible({ timeout: 30_000 });
  await page.screenshot({ path: `${shots}${info.project.name}-dashboard.png`, fullPage: true });
});

test("API rejects unauthenticated access", async ({ request }) => {
  const res = await request.get("/api/meals");
  expect(res.status()).toBe(401);
  const sc = await request.post("/api/shortcut/log", { multipart: { note: "x" } });
  expect(sc.status()).toBe(401);
  expect(((await sc.json()) as { message: string }).message).toContain("No token arrived");
});

test("the ready-made Shortcut downloads without signing in", async ({ request }) => {
  const res = await request.get("/log-meal.shortcut", { maxRedirects: 0 });
  expect(res.status()).toBe(200);
  expect(res.headers()["content-disposition"]).toContain("Log meal.shortcut");
  expect((await res.body()).equals(readFileSync(join(__dirname, "../../public/log-meal.shortcut")))).toBe(true);
});

test("shortcut token logs a meal", async ({ page, request }) => {
  await login(page);
  const created = await page.request.post("/api/shortcut/tokens", { data: { name: "e2e" } });
  expect(created.status()).toBe(201);
  const { token } = (await created.json()) as { token: string };
  const res = await request.post("/api/shortcut/log", { headers: { Authorization: `Bearer ${token}`, "Idempotency-Key": "e2e-1" }, multipart: { note: "salmon with rice" } });
  expect(res.status()).toBe(201);
  const body = (await res.json()) as { ok: boolean; mealId: string };
  expect(body.ok).toBe(true);
  const again = await request.post("/api/shortcut/log", { headers: { Authorization: `Bearer ${token}`, "Idempotency-Key": "e2e-1" }, multipart: { note: "salmon with rice" } });
  expect(((await again.json()) as { mealId: string }).mealId).toBe(body.mealId);
});

test("inference failure keeps the note, does not pile up copies, and retry works", async ({ page }) => {
  await login(page);
  await page.goto("/log");
  await page.getByTestId("log-mode-text").click();
  await page.getByTestId("log-context").fill("simulate outage with soup");
  await page.getByTestId("log-submit").click();
  const alert = page.getByRole("alert").filter({ hasText: /not responding/i });
  await expect(alert).toBeVisible();
  await expect(page.getByTestId("log-context")).toHaveValue("simulate outage with soup");
  await alert.getByRole("button", { name: "Retry" }).click();
  await expect(alert).toBeVisible();
  const { meals } = (await (await page.request.get("/api/meals")).json()) as { meals: { status: string }[] };
  expect(meals.filter((m) => m.status === "failed")).toHaveLength(1);
  await page.getByTestId("log-context").fill("chicken soup");
  await page.getByTestId("log-submit").click();
  await expect(page.getByTestId("log-result")).toBeVisible();
});

test("widgets can be reordered with buttons and the order persists", async ({ page }) => {
  await login(page);
  await page.request.post("/api/dashboard/preset", { data: { preset: "macros" } });
  await page.goto("/");
  const order = () => page.locator('[data-testid^="widget-"]').evaluateAll((els) => els.map((e) => e.textContent?.match(/^(Calories|Protein|Carbohydrates)/)?.[0] ?? "").slice(0, 2));
  await page.getByTestId("dashboard-customize").click();
  await page.getByRole("button", { name: "Move Calories today down" }).click();
  await page.getByTestId("dashboard-save").click();
  await expect(page.getByTestId("dashboard-customize")).toBeVisible();
  await page.reload();
  await expect.poll(order).toEqual(["Protein", "Calories"]);
});

test("micronutrient preset, monthly summary and custom comparison", async ({ page }, info) => {
  await login(page);
  await page.request.post("/api/dashboard/preset", { data: { preset: "micronutrients" } });
  await page.goto("/");
  await expect(page.getByTestId("widget-micronutrient_overview")).toContainText("Vitamin C");
  // One day of records is not enough to talk about gaps.
  await expect(page.getByTestId("widget-nutritional_gaps")).toContainText(/insufficient|not enough|more days/i);
  await page.screenshot({ path: `${shots}${info.project.name}-micronutrients.png`, fullPage: true });

  await page.getByTestId("dashboard-customize").click();
  await page.getByTestId("dashboard-add-widget").click();
  await page.getByRole("button", { name: "Add Monthly summary" }).click();
  await page.getByTestId("dashboard-save").click();
  await expect(page.getByTestId("widget-monthly_summary")).toContainText(/this month/i);

  const res = await page.request.put("/api/dashboard", { data: { widgets: [{ type: "range_comparison", position: 0, size: "medium", config: { nutrients: ["protein"], periodA: { start: "2026-12-01", end: "2026-12-15" }, periodB: { start: "2026-11-01", end: "2026-11-15" } }, hidden: false }] } });
  expect(res.status()).toBe(200);
  await page.goto("/");
  await expect(page.getByTestId("widget-range_comparison")).toContainText(/First period/);
});

test("summary mode can be switched to local and back", async ({ page }) => {
  await login(page);
  await page.goto("/settings#ai");
  await page.getByRole("radio", { name: /Local AI/ }).check();
  await expect(page.getByTestId("local-ai")).toContainText(/Not available here|Download \d+ MB/);
  await page.getByRole("button", { name: "Save summary settings" }).click();
  await expect(page.getByText("Summary settings saved")).toBeVisible();
  await page.request.post("/api/dashboard/preset", { data: { preset: "macros" } });
  await page.goto("/");
  await expect(page.getByTestId("widget-weekly_summary").getByRole("button", { name: "Rewrite on this device" })).toBeVisible();
  await page.request.patch("/api/preferences", { data: { summary_mode: "deterministic" } });
  await page.reload();
  await expect(page.getByTestId("widget-weekly_summary")).toContainText("from your numbers, no AI");
});

test("saved food logs without AI, and export contains it", async ({ page }) => {
  await login(page);
  type Usage = { month: { requests: number }; recent: unknown[]; foods: { mealsWithoutAi: number } };
  const usage = async () => {
    const body = (await (await page.request.get("/api/usage")).json()) as Usage & { usage?: Usage };
    const { month, recent, foods } = body.usage ?? body;
    return { ai: JSON.stringify({ month, recent }), withoutAi: foods.mealsWithoutAi };
  };
  const before = await usage();
  const created = await page.request.post("/api/saved-foods", { data: { name: "Test shake", nutrients: { protein: { value: 30, source: "user" }, calories: { value: 200, source: "user" } } } });
  expect(created.status()).toBe(201);
  const { food } = (await created.json()) as { food: { id: string } };
  await page.goto("/saved");
  await page.getByTestId(`saved-log-${food.id}`).click();
  await expect(page.getByText("Logged Test shake.")).toBeVisible();
  // The AI log is unchanged (mock requests would show in it too), and the meal is counted as one that needed none.
  await expect.poll(usage).toEqual({ ai: before.ai, withoutAi: before.withoutAi + 1 });
  const json = await page.request.get("/api/export?format=json");
  expect(json.headers()["content-disposition"]).toContain("attachment");
  expect(await json.text()).toContain("Test shake");
  expect(await (await page.request.get("/api/export?format=csv")).text()).toContain("Test shake");
  const found = (await (await page.request.get("/api/meals?q=broccoli")).json()) as { meals: unknown[] };
  expect(found.meals.length).toBeGreaterThan(0);
});

test("MCP: log and edit a meal, and refuse a bad token", async ({ page, request }) => {
  await login(page);
  const { token } = (await (await page.request.post("/api/shortcut/tokens", { data: { name: "mcp" } })).json()) as { token: string };
  const call = (auth: string, name: string, args: object) =>
    request.post("/api/mcp", { headers: { Authorization: `Bearer ${auth}`, Accept: "application/json, text/event-stream" }, data: { jsonrpc: "2.0", id: 1, method: "tools/call", params: { name, arguments: args } } });
  expect((await call("nope", "log_meal_text", { description: "eggs" })).status()).toBe(401);
  const logged = await (await call(token, "log_meal_text", { description: "two eggs and toast" })).text();
  const id = logged.match(/Meal id ([0-9a-f-]{36})/)?.[1];
  expect(id).toBeTruthy();
  expect(await (await call(token, "edit_meal", { meal_id: id, correction: "remove the butter", title: "Plain eggs" })).text()).toContain("Plain eggs");
  const { meal } = (await (await page.request.get(`/api/meals/${id}`)).json()) as { meal: { ingredients: { name: string }[] } };
  expect(meal.ingredients.map((i) => i.name)).not.toContain("butter");
});

test("onboarding walks through every step", async ({ page }, info) => {
  await setOnboarded(userId, false);
  await login(page);
  await expect(page).toHaveURL(/onboarding/);
  for (const title of ["Where and who", "What to keep an eye on", "Your dashboard"]) {
    await page.getByRole("button", { name: "Next", exact: true }).click();
    await expect(page.getByRole("heading", { name: title })).toBeVisible();
  }
  await page.getByRole("radio", { name: /Food journal/ }).check();
  for (const title of ["Summaries", "Before saving", "Ready to go"]) {
    await page.getByRole("button", { name: "Next", exact: true }).click();
    await expect(page.getByRole("heading", { name: title })).toBeVisible();
  }
  await expect(page.getByTestId("onboarding-ready")).toContainText("Demo mode");
  await page.screenshot({ path: `${shots}${info.project.name}-onboarding.png`, fullPage: true });
  await page.getByRole("button", { name: "Log your first meal" }).click();
  await page.waitForURL(/\/log/);
  await page.goto("/");
  await expect(page.getByTestId("widget-recent_photos")).toBeVisible();
});

test("deleting the account removes the user and photo files", async ({ page }) => {
  const doomed = await createThrowawayUser();
  await login(page, doomed.email);
  const res = await page.request.post("/api/meals", { multipart: { photos: { name: "p.jpg", mimeType: "image/jpeg", buffer: readFileSync(photoPath) }, context: "bye", review: "false" } });
  expect(res.status()).toBe(201);
  expect(await countPhotos(doomed.id)).toBe(1);
  expect((await page.request.delete("/api/account", { data: { confirm: "no" } })).status()).toBe(400);
  expect((await page.request.delete("/api/account", { data: { confirm: "DELETE" } })).status()).toBe(200);
  expect(await countPhotos(doomed.id)).toBe(0);
  expect(await userExists(doomed.id)).toBe(false);
});
