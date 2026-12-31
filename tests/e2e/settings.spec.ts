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
  await page.getByLabel("Paper", { exact: true }).selectOption("grid");
  await expect(page.locator(".desk")).toHaveAttribute("data-paper", "grid");
  await page.getByLabel("Week chart", { exact: true }).selectOption("off");
  await expect(page.getByText("Layout saved").first()).toBeVisible();
  await expect(async () => {
    await page.goto("/");
    await expect(page.getByTestId("week-grid")).toHaveCount(0, { timeout: 1000 });
  }).toPass();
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
  await look.getByRole("button", { name: "Undo" }).click();
  await expect(page.locator(".desk")).toHaveAttribute("data-highlighter", "yellow");
  expect(errors).toEqual([]);
  expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
});
