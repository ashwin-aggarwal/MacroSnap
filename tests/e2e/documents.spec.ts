import { join } from "node:path";
import { expect, test } from "@playwright/test";
import { ensureUser, login, resetUserData } from "./helpers";

const shots = join(__dirname, "../../docs/screenshots/");

test.beforeAll(async () => {
  await resetUserData(await ensureUser());
});

/** The smallest file the page counter accepts; the sample AI never opens it. */
const pdf = (pages: number) => ({ name: "menu.pdf", mimeType: "application/pdf", buffer: Buffer.from(`%PDF-1.4\n${"<</Type /Page>>\n".repeat(pages)}%%EOF`) });

test("a PDF becomes a list of foods to pick from", async ({ page }, info) => {
  await login(page);
  await page.goto("/saved");
  await page.getByTestId("saved-new").click();
  await page.getByTestId("add-document").click();
  const dialog = page.getByRole("dialog");
  await page.getByTestId("document-input").setInputFiles(pdf(9));
  await expect(dialog.getByRole("alert")).toContainText("9 pages");

  await dialog.getByLabel("Name (optional)").fill("Lunch menu");
  await page.getByTestId("document-input").setInputFiles(pdf(2));
  await expect(dialog.getByRole("heading", { name: "Lunch menu" })).toBeVisible({ timeout: 30_000 });
  await expect(dialog.getByRole("link", { name: "Open the PDF" })).toBeVisible();
  await expect(dialog).toContainText("don't fit the protein, carbs and fat");
  await expect(page.getByTestId("document-save")).toBeDisabled();
  await dialog.getByRole("checkbox", { name: /Turkey club/ }).check();
  await dialog.getByRole("checkbox", { name: /Tomato soup/ }).check();
  await page.screenshot({ path: `${shots}${info.project.name}-document.png` });
  // Looking at one food closely does not lose the ticks.
  await dialog.getByRole("button", { name: /Edit Turkey club/ }).click();
  await page.keyboard.press("Escape");
  await expect(page.getByTestId("document-save")).toHaveText("Save 2 foods");
  await page.getByTestId("document-save").click();
  await expect(dialog.getByText("saved", { exact: true })).toHaveCount(2);

  // A line with odd numbers can be corrected first, and the document stays open.
  await dialog.getByRole("button", { name: /Edit Blueberry muffin/ }).click();
  const editor = page.getByRole("dialog", { name: "Check the food" });
  await page.keyboard.press("Escape");
  await expect(editor).toHaveCount(0);
  await expect(dialog.getByRole("button", { name: /Edit Blueberry muffin/ })).toBeFocused();
  await dialog.getByRole("button", { name: /Edit Blueberry muffin/ }).click();
  await editor.getByLabel(/^Calories/).fill("390");
  await page.getByTestId("saved-editor-save").click();
  // The message is above the open document, not behind it.
  const note = page.getByRole("status").filter({ hasText: "Blueberry muffin is in your foods" });
  await expect(note).toBeVisible();
  expect(await page.locator(".toasts").evaluate((el) => el.matches(":popover-open"))).toBe(true);
  await expect(dialog.getByText("saved", { exact: true })).toHaveCount(3);
  await dialog.getByText("Name and notes", { exact: true }).click();
  await dialog.getByLabel("Notes").fill(`Only on weekdays ${"x".repeat(100)}`);
  await dialog.getByRole("button", { name: "Save name and notes" }).click();
  await dialog.getByRole("button", { name: "Close" }).click();
  await expect(page.getByRole("article", { name: "Lunch menu" })).toContainText("Only on weekdays");
  expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);

  await page.getByTestId("section-foods").click();
  await expect(page.getByRole("article", { name: "Blueberry muffin" })).toContainText("390 kcal");
  await expect(page.getByRole("article")).toHaveCount(3);
  await page.screenshot({ path: `${shots}${info.project.name}-saved.png`, fullPage: true });

  // Search reaches inside documents, and deleting one keeps the foods.
  await page.getByLabel("Search everything saved").fill("tomato");
  await expect(page.getByTestId("section-documents")).toContainText("(1)");
  await page.getByTestId("section-documents").click();
  await page.getByRole("article", { name: "Lunch menu" }).getByRole("button", { name: "Delete" }).click();
  await dialog.getByRole("button", { name: "Delete" }).click();
  await expect(page.getByRole("article")).toHaveCount(0);
  await page.getByTestId("section-foods").click();
  await expect(page.getByRole("article", { name: "Tomato soup" })).toBeVisible();
});

test("pasted text and recipes land in their own sections", async ({ page }) => {
  await login(page);
  await page.goto("/saved");
  await page.getByTestId("section-documents").click();
  await page.getByRole("button", { name: "Add a document" }).click();
  const dialog = page.getByRole("dialog");
  await dialog.getByLabel("Or paste the text").fill("Tomato soup, 1 bowl: 180 kcal, protein 4 g, carbs 24 g, fat 8 g");
  await dialog.getByRole("button", { name: "Read the text" }).click();
  await expect(dialog.getByText("The text you pasted")).toBeVisible({ timeout: 30_000 });
  await dialog.getByRole("button", { name: "Close" }).click();

  await page.request.post("/api/saved-foods", { data: { name: "Sunday chili", kind: "recipe", ingredients: [{ name: "Beans", nutrients: { calories: { value: 200, source: "user" } } }] } });
  await page.reload();
  await expect(page.getByRole("article", { name: "Sunday chili" })).toHaveCount(0);
  await page.getByTestId("section-meals").click();
  await expect(page.getByRole("article", { name: "Sunday chili" })).toBeVisible();
});

test("a food that is not in the list can be looked up online, with its source", async ({ page }, info) => {
  await login(page);
  await page.goto("/saved?add=1");
  const dialog = page.getByRole("dialog");
  const find = async (words: string) => {
    await dialog.getByLabel("Food to search for").fill(words);
    await dialog.getByRole("button", { name: "Search", exact: true }).click();
    await page.getByTestId("look-online").click();
  };
  await dialog.getByRole("button", { name: "Search for a food" }).click();
  await find("nowhere stew");
  await expect(dialog.getByRole("alert")).toContainText("No page with clear numbers");
  await find("mock grill chicken burrito");
  await expect(dialog.getByRole("link", { name: "Open example.com" })).toHaveAttribute("href", "https://example.com/mock-grill/nutrition");
  await expect(dialog.getByLabel(/^Calories/)).toHaveValue("760");
  await page.screenshot({ path: `${shots}${info.project.name}-lookup.png` });
  await page.getByTestId("saved-editor-save").click();
  await expect(page.getByRole("article", { name: "Chicken burrito" })).toContainText("a web page");

  // Asking again finds the saved one, without paying for another search.
  await page.goto("/saved?add=1");
  await dialog.getByRole("button", { name: "Search for a food" }).click();
  await find("mock grill chicken burrito");
  await expect(dialog).toContainText("You already have");
  await dialog.getByRole("button", { name: "Use the one I have" }).click();
  await expect(page.getByRole("article", { name: "Chicken burrito" })).toHaveCount(1);
});
