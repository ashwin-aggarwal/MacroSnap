import { join } from "node:path";
import { expect, test } from "@playwright/test";
import { ensureUser, login, resetUserData } from "./helpers";

const shots = join(__dirname, "../../docs/screenshots/");

test.beforeEach(async () => {
  await resetUserData(await ensureUser());
});

test("your AI: models with prices, and a bad key is refused", async ({ page }, info) => {
  await login(page);
  await page.goto("/settings");
  const box = page.locator("#your-ai");
  await expect(box.getByText("demo mode, with made-up results")).toBeVisible();
  await box.getByRole("button", { name: "ChatGPT models" }).click();
  await expect(box.getByText(/GPT-6.3 Astra/)).toBeVisible();
  await box.getByLabel("OpenAI API key").fill("too short");
  await box.getByRole("button", { name: "Check and save key" }).click();
  await expect(page.getByText("That does not look like an API key.", { exact: false })).toBeVisible();
  await expect(box.getByLabel("OpenAI API key")).toHaveAttribute("type", "password");
  await box.getByRole("button", { name: "Claude" }).click();
  await box.screenshot({ path: `${shots}${info.project.name}-your-ai.png` });
  expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
});

test("layout by hand, and back", async ({ page }) => {
  await login(page);
  await page.goto("/settings");
  expect((await page.request.post("/api/meals", { data: { context: "chicken bowl" } })).ok()).toBe(true);
  await page.getByLabel("Paper", { exact: true }).focus();
  await page.getByLabel("Paper", { exact: true }).selectOption("grid");
  await expect(page.locator(".desk")).toHaveAttribute("data-paper", "grid");
  await expect(page.getByLabel("Paper", { exact: true })).toBeFocused();
  // Several quick changes must all be kept.
  const last = page.waitForResponse((r) => r.url().endsWith("/api/preferences") && (r.request().postData() ?? "").includes("ledger"));
  for (const name of ["Week chart", "Ingredient lists", "Day ledger (nutrient table)"]) await page.getByLabel(name, { exact: true }).selectOption("off");
  await last;
  await expect(page.getByText("Layout saved").first()).toBeVisible();
  await expect(async () => {
    await page.goto("/");
    await expect(page.getByTestId("week-grid")).toHaveCount(0, { timeout: 1000 });
  }).toPass();
  for (const url of ["/journal?view=week", "/journal?q=chicken"]) {
    await page.goto(url);
    await expect(page.getByTestId("meal-card")).toHaveCount(1);
    await expect(page.getByText("chicken breast, grilled")).toHaveCount(0);
    await expect(page.getByText("Day ledger", { exact: false })).toHaveCount(0);
  }
  await page.goto("/settings");
  await page.getByRole("button", { name: "Reset to the original layout" }).click();
  await expect(page.locator(".desk")).toHaveAttribute("data-paper", "dots");
});

test("layout chat: look changes at once, meals only after Apply, both undo", async ({ page }, info) => {
  await login(page);
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  const { meal } = (await (await page.request.post("/api/meals", { data: { context: "chicken bowl" } })).json()) as { meal: { id: string; title: string } };
  type Got = { meal: { title: string; reviewStatus: string; ingredients: { grams: number }[] } };
  const read = async () => ((await (await page.request.get(`/api/meals/${meal.id}`)).json()) as Got).meal;

  await page.goto("/settings");
  await page.getByRole("button", { name: "Change it by chatting" }).click();
  const chat = page.getByRole("region", { name: "Layout chat" });
  const say = async (text: string) => {
    await chat.getByLabel("Message").fill(text);
    await chat.getByRole("button", { name: "Send" }).click();
  };
  await say("put the week first and use a pink highlighter");
  await expect(page.locator(".desk")).toHaveAttribute("data-highlighter", "pink");
  const look = chat.getByTestId("chat-change").first();
  await expect(look.getByText("First page: The week")).toBeVisible();

  await say("rename my lunch to Big Bowl and make the chicken 300 g");
  const edit = chat.getByTestId("chat-change").nth(1);
  await expect(edit.getByText(/150 g to 300 g/)).toBeVisible();
  expect((await read()).title).toBe(meal.title);
  await chat.screenshot({ path: `${shots}${info.project.name}-layout-chat.png` });
  await edit.getByRole("button", { name: "Apply" }).click();
  await expect(edit.getByText("Done")).toBeVisible();
  expect(await read()).toMatchObject({ title: expect.stringMatching(/^big bowl/), ingredients: [{ grams: 300 }, {}, {}, {}] });
  await edit.getByRole("button", { name: "Undo" }).click();
  await expect(edit.getByText("Undone")).toBeVisible();
  expect(await read()).toMatchObject({ title: meal.title, reviewStatus: "unreviewed", ingredients: [{ grams: 150 }, {}, {}, {}] });

  await say("break the rules");
  await expect(chat.getByText("I could not do that with the changes I am allowed to make.")).toBeVisible();
  await say("blue");
  const blue = chat.getByTestId("chat-change").nth(2);
  await expect(page.locator(".desk")).toHaveAttribute("data-highlighter", "blue");
  await expect(look.getByRole("button", { name: "Undo" })).toHaveCount(0);
  await blue.getByRole("button", { name: "Undo" }).click();
  await expect(page.locator(".desk")).toHaveAttribute("data-highlighter", "pink");
  await look.getByRole("button", { name: "Undo" }).click();
  await expect(page.locator(".desk")).toHaveAttribute("data-highlighter", "yellow");
  await chat.getByRole("button", { name: "Close" }).click();
  await expect(page.getByRole("button", { name: "Change it by chatting" })).toBeFocused();
  expect(errors).toEqual([]);
  expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
});
