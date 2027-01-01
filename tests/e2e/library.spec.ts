import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { expect, test } from "@playwright/test";
import sharp from "sharp";
import { barcodeImage, ensureUser, login, resetUserData, seedProduct } from "./helpers";

const shots = join(__dirname, "../../docs/screenshots/");
let photoPath = "";

test.beforeAll(async () => {
  await resetUserData(await ensureUser());
  mkdirSync(shots, { recursive: true });
  photoPath = join(shots, `.e2e-label-${test.info().project.name}.jpg`);
  writeFileSync(photoPath, await sharp({ create: { width: 900, height: 1200, channels: 3, background: { r: 240, g: 240, b: 235 } } }).jpeg().toBuffer());
});

test("scan a label, check it, and reuse it from the log screen without AI", async ({ page }, info) => {
  await login(page);
  await page.goto("/log");
  await page.getByTestId("staple-add").click();
  await page.getByTestId("add-label-input").setInputFiles(photoPath);
  const dialog = page.getByRole("dialog");
  await expect(dialog.getByText("Check the label")).toBeVisible({ timeout: 60_000 });
  await expect(dialog.getByLabel("Name")).toHaveValue("Oat granola");
  await expect(dialog.getByLabel("Serving grams")).toHaveValue("55");
  // Nutrients the label does not show stay blank, not zero.
  await expect(dialog.getByLabel(/^Zinc/)).toHaveValue("");
  await page.screenshot({ path: `${shots}${info.project.name}-label-check.png`, fullPage: true });
  await dialog.getByLabel(/^Protein/).fill("5");
  await page.getByTestId("saved-editor-save").click();
  await expect(dialog).toBeHidden();

  const picker = page.getByTestId("staple-picker");
  await expect(picker.getByRole("button", { name: "Mock Mills Oat granola" })).toHaveAttribute("aria-pressed", "true");
  await picker.getByLabel(/^How much/).fill("110");
  await picker.getByLabel(/^Unit for/).selectOption("g");
  await page.screenshot({ path: `${shots}${info.project.name}-staples.png`, fullPage: true });
  await expect(page.getByTestId("log-submit")).toHaveText("Save without AI");
  await page.getByTestId("log-submit").click();
  const result = page.getByTestId("log-result");
  await expect(result).toContainText("460 kcal", { timeout: 30_000 });
  await expect(result).toContainText("no AI used");

  // The same thing in words is understood too.
  await result.getByRole("button", { name: "Log another" }).click();
  await page.getByTestId("log-mode-text").click();
  await page.getByTestId("log-context").fill("half cup of oat granola");
  await page.getByTestId("log-submit").click();
  await expect(result).toContainText("no AI used", { timeout: 30_000 });

  // Scanning the same package again offers to update it, not to add a copy.
  await page.goto("/saved");
  await page.getByTestId("saved-new").click();
  await page.getByTestId("add-label-input").setInputFiles(photoPath);
  await dialog.getByRole("button", { name: "Update it with this label" }).click({ timeout: 60_000 });
  await page.getByTestId("saved-editor-save").click();
  await expect(dialog).toBeHidden();
  await expect(page.getByRole("article", { name: "Oat granola" })).toHaveCount(1);
  await page.getByRole("button", { name: "History" }).first().click();
  await expect(dialog).toContainText("version 2");
  await expect(dialog.getByRole("img", { name: /Label of/ })).toBeVisible();
});

test("saved foods are used in estimates, and unclear ones are asked about", async ({ page }, info) => {
  await login(page);
  const add = async (data: object) => ((await (await page.request.post("/api/saved-foods", { data: { verified: true, servingGrams: 100, servingLabel: "100 g", ...data } })).json()) as { food: { id: string } }).food.id;
  const staple = await add({ name: "Broccoli", isStaple: true, nutrients: { calories: { value: 1000, source: "label" } } });
  const a = await add({ name: "Jasmine white rice", nutrients: { calories: { value: 2000, source: "label" } } });
  const b = await add({ name: "Sushi white rice", nutrients: { calories: { value: 3000, source: "label" } } });
  try {
    await page.goto("/log");
    await page.getByTestId("log-mode-text").click();
    await page.getByTestId("log-context").fill("my usual bowl");
    await page.getByTestId("log-submit").click();
    const result = page.getByTestId("log-result");
    await expect(result).toContainText("From your foods: Broccoli", { timeout: 60_000 });
    const ask = page.getByTestId("which-food");
    await expect(ask).toContainText(/Which white rice/);
    await page.screenshot({ path: `${shots}${info.project.name}-which-food.png`, fullPage: true });
    await ask.getByRole("button", { name: "Sushi white rice" }).click();
    await expect(ask).toBeHidden();
    await expect(result).toContainText("Sushi white rice");
    const { meals } = (await (await page.request.get("/api/meals?limit=1")).json()) as { meals: { totals: { calories: { value: number } } }[] };
    // 80 g broccoli and 160 g rice from the saved foods: 800 + 4800, plus chicken and oil.
    expect(meals[0].totals.calories.value).toBeGreaterThan(5600);
  } finally {
    for (const id of [staple, a, b]) await page.request.delete(`/api/saved-foods/${id}`);
  }
});

test("a barcode photo finds the product", async ({ page }) => {
  await seedProduct("4006381333931", { product_name: "Test muesli", brands: "Kiosk", serving_size: "40 g", serving_quantity: 40, nutriments: { "energy-kcal_100g": 400, proteins_100g: 10, carbohydrates_100g: 65, fat_100g: 10 } });
  await login(page);
  await page.goto("/saved?add=1");
  const dialog = page.getByRole("dialog");
  await dialog.getByRole("button", { name: "Barcode" }).click();
  await dialog.getByLabel(/type the number/i).fill("4006381333932");
  await dialog.getByRole("button", { name: "Look it up" }).click();
  await expect(dialog.getByRole("alert")).toContainText("not a valid barcode");
  await page.getByTestId("add-barcode-input").setInputFiles({ name: "code.png", mimeType: "image/png", buffer: await barcodeImage("4006381333931") });
  await expect(dialog.getByLabel("Name")).toHaveValue("Test muesli", { timeout: 30_000 });
  await expect(dialog.getByLabel(/^Cal|^kcal/i).first()).toHaveValue("160");
  await page.getByTestId("saved-editor-save").click();
  await expect(page.getByRole("article", { name: "Test muesli" })).toContainText("Open Food Facts");
});

test("save a label from the log screen, and straight from Saved", async ({ page }) => {
  // The pretend AI always reads the same product, so start without it.
  await resetUserData(await ensureUser());
  await login(page);
  await page.goto("/log");
  await page.getByTestId("log-mode-label").click();
  await page.getByTestId("log-photo-input").setInputFiles(photoPath);
  await page.getByTestId("log-save-label").click();
  const dialog = page.getByRole("dialog");
  await expect(dialog.getByText("Check the label")).toBeVisible({ timeout: 60_000 });
  // The save button is on screen without scrolling.
  await expect(dialog.getByTestId("saved-editor-save")).toBeInViewport();
  await page.screenshot({ path: test.info().outputPath("label-editor.png") });
  await dialog.getByLabel("Name", { exact: true }).fill("Label from log");
  await dialog.getByTestId("saved-editor-save").click();
  await expect(page.getByRole("status").filter({ hasText: "Label from log" })).toBeVisible();

  await page.goto("/saved");
  await expect(page.getByRole("article", { name: /Label from log/ })).toBeVisible();
  await page.getByTestId("saved-label-input").setInputFiles(photoPath);
  await expect(dialog.getByText("Check the label")).toBeVisible({ timeout: 60_000 });
});
