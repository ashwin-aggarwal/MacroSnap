import { join } from "node:path";
import { expect, test } from "@playwright/test";
import { ensureUser, login, resetUserData } from "./helpers";

const shots = join(__dirname, "../../docs/screenshots/");

test.beforeEach(async () => {
  await resetUserData(await ensureUser());
});

const sideways = () => document.documentElement.scrollWidth - innerWidth;

test("month view: meals, moving between months, opening a day", async ({ page }, info) => {
  await login(page);
  const phone = info.project.name === "mobile";
  const day = (back: number) => new Date(Date.now() - back * 86_400_000);
  const post = async (context: string, eatenAt: Date) => {
    const res = await page.request.post("/api/meals", { data: { context, eatenAt: eatenAt.toISOString() } });
    expect(res.ok()).toBe(true);
    return ((await res.json()) as { meal: { id: string; localDate: string } }).meal;
  };
  const old = await post("chicken bowl", day(40));
  for (let i = 0; i < 6; i++) await post(["chicken bowl", "two eggs and toast"][i % 2], new Date(day(40).getTime() + (i + 1) * 60_000));

  await page.goto(`/journal?view=month&date=${old.localDate}`);
  const grid = page.getByTestId("month-grid");
  const cell = grid.locator(`td[data-date="${old.localDate}"]`);
  await expect(cell.getByRole("link", { name: /7 meals, [\d,]+ calories/ })).toBeVisible();
  if (phone) await expect(cell.locator(".month-bars i")).toHaveCount(6);
  else {
    await expect(cell.locator(".month-meals a")).toHaveCount(4);
    await expect(cell.getByText("4 more")).toBeVisible();
  }
  expect(await page.evaluate(sideways)).toBeLessThanOrEqual(0);

  await page.getByRole("link", { name: "Next month" }).click();
  await expect(grid.locator(`td[data-date="${old.localDate}"]`)).toHaveCount(0);
  await page.getByRole("link", { name: "Previous month" }).click();
  await cell.getByRole("link", { name: /7 meals/ }).click();
  await expect(page).toHaveURL(new RegExp(`date=${old.localDate}&view=day`));
  await expect(page.locator(".timeline").getByTestId("meal-card")).toHaveCount(7);
});

test("month can be the opening view, and is drawn from sample meals", async ({ page }, info) => {
  await login(page);
  await page.goto("/settings");
  await page.getByLabel("Journal opens on", { exact: true }).selectOption("month");
  await expect(page.getByText("Layout saved").first()).toBeVisible();
  // Saved foods, because AI logging is limited to 20 a minute.
  const foods: string[] = [];
  for (const [name, kcal] of [["Oatmeal with berries", 340], ["Chicken rice bowl", 528], ["Salmon with sweet potato and spinach", 610], ["Apple and peanut butter", 220]] as const) {
    const res = await page.request.post("/api/saved-foods", { data: { name, nutrients: { calories: { value: kcal, source: "user" } } } });
    foods.push(((await res.json()) as { food: { id: string } }).food.id);
  }
  const noon = new Date();
  noon.setUTCHours(12, 0, 0, 0);
  const meals = [["breakfast", 0], ["lunch", 5], ["dinner", 11], ["snack", 8]] as const;
  for (let d = 1; d <= 26; d++) {
    if (d % 9 === 0) continue;
    await Promise.all(meals.slice(0, d % 3 === 0 ? 4 : 3).map(([mealType, hour], i) => page.request.post(`/api/saved-foods/${foods[i]}/log`, { data: { mealType, eatenAt: new Date(noon.getTime() - d * 86_400_000 + hour * 3_600_000).toISOString() } })));
  }
  await page.goto("/journal");
  await expect(page.getByTestId("month-grid")).toBeVisible();
  // A long name is cut short, never drawn over the next day.
  expect(await page.locator(".month-meals a").evaluateAll((all) => all.filter((a) => a.getBoundingClientRect().right > a.closest("td")!.getBoundingClientRect().right + 1).length)).toBe(0);
  await page.screenshot({ path: `${shots}${info.project.name}-journal-month.png`, fullPage: true });
});

test("delete straight from the journal, with undo", async ({ page }) => {
  await login(page);
  expect((await page.request.post("/api/meals", { data: { context: "chicken bowl" } })).ok()).toBe(true);
  for (const url of ["/journal", "/journal?view=week"]) {
    await page.goto(url);
    const cards = page.getByTestId("meal-card");
    await expect(cards).toHaveCount(1);
    await cards.getByRole("button", { name: /^Delete / }).click();
    await expect(cards).toHaveCount(0);
    await page.getByRole("button", { name: "Undo" }).click();
    await expect(cards).toHaveCount(1);
  }
});
