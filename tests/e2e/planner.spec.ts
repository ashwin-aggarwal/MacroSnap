import { expect, test } from "@playwright/test";
import { join } from "node:path";
import sharp from "sharp";
import { ensureUser, login, resetUserData } from "./helpers";

const shots = join(__dirname, "../../docs/screenshots/");

test.beforeAll(async () => {
  await resetUserData(await ensureUser());
});

test("today: one-tap food, undo, photo on the timeline, week grid", async ({ page }, info) => {
  await login(page);
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  const created = await page.request.post("/api/saved-foods", { data: { name: "Test shake", nutrients: { protein: { value: 30, source: "user" }, calories: { value: 200, source: "user" } } } });
  const { food } = (await created.json()) as { food: { id: string } };

  await page.goto("/");
  await expect(page.getByText("Nothing logged yet today.")).toBeVisible();
  await page.getByTestId(`quick-${food.id}`).click();
  await expect(page.locator(".timeline").getByTestId("meal-card")).toHaveCount(1);
  await expect(page.getByText("day so far: 200")).toBeVisible();
  await page.getByRole("button", { name: "Undo" }).click();
  await expect(page.locator(".timeline").getByTestId("meal-card")).toHaveCount(0);

  // A text meal can be given its real photo without changing its numbers.
  expect((await page.request.post("/api/meals", { data: { context: "two scrambled eggs and toast" } })).status()).toBe(201);
  await page.reload();
  const entry = page.locator(".timeline").getByTestId("meal-card").first();
  const before = await entry.getByText(/kcal/).textContent();
  const buffer = await sharp({ create: { width: 800, height: 600, channels: 3, background: { r: 200, g: 170, b: 120 } } }).jpeg().toBuffer();
  await entry.getByLabel(/^Add a photo to/).setInputFiles({ name: "plate.jpg", mimeType: "image/jpeg", buffer });
  await expect(entry.locator("img")).toBeVisible();
  await expect(entry.getByText(/kcal/)).toHaveText(before ?? "");

  const grid = page.getByTestId("week-grid");
  await grid.getByRole("button", { name: "Protein" }).click();
  await expect(grid.locator("a[aria-current=date]")).toHaveAttribute("aria-label", /1 meal, .* protein/);
  await page.screenshot({ path: `${shots}${info.project.name}-today.png` });
  await grid.getByRole("link").first().click();
  await expect(page).toHaveURL(/\/journal\?date=/);
  await expect(page.getByText(/so its intake is unknown/)).toBeVisible();
  await page.getByRole("link", { name: "Next day" }).click();
  await expect(page.getByTestId("week-grid")).toBeVisible();
  expect(errors).toEqual([]);
  expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
});

test("a correction keeps numbers that came from a label", async ({ page }) => {
  await login(page);
  const { meal } = (await (await page.request.post("/api/meals", { data: { context: "nutrition facts label" } })).json()) as { meal: { id: string } };
  type Got = { meal: { ingredients: { nutrients: Record<string, { value: number; source: string }> }[] } };
  const read = async () => ((await (await page.request.get(`/api/meals/${meal.id}`)).json()) as Got).meal.ingredients[0].nutrients.calories;
  const before = await read();
  expect(before.source).toBe("label");
  expect((await page.request.post(`/api/meals/${meal.id}/correct`, { data: { text: "it was a snack" } })).status()).toBe(200);
  expect(await read()).toEqual(before);
});
