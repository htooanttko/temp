import { expect, test } from "@playwright/test";

test("guest can discover and preview both initial templates", async ({ page }) => {
  await page.goto("/templates");
  await expect(page.getByRole("heading", { name: "Choose a template" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Gift Website" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Apology Website" })).toBeVisible();

  await page.getByRole("article").filter({ has: page.getByRole("heading", { name: "Gift Website" }) }).getByRole("link", { name: "Preview template" }).click();
  await expect(page).toHaveURL(/\/templates\/gift$/);
  await expect(page.getByRole("heading", { name: "Gift Website" })).toBeVisible();
  await page.getByRole("link", { name: "Use this template" }).click();
  await expect(page).toHaveURL(/\/editor\/new\/gift$/);
  await expect(page.getByLabel("Heading")).toBeVisible();
});

test("guest can customise and recover a local draft", async ({ page }) => {
  await page.goto("/editor/new/gift");
  const heading = page.getByLabel("Heading");
  await heading.fill("A browser saved gift");
  await expect(page.getByRole("status")).toContainText("Saved in this browser.");
  await page.reload();
  await expect(page.getByLabel("Heading")).toHaveValue("A browser saved gift");
  await expect(page.getByRole("status")).toContainText("Recovered a draft saved in this browser.");
});

test("public routes include baseline security headers", async ({ request }) => {
  const response = await request.get("/templates");
  expect(response.ok()).toBeTruthy();
  expect(response.headers()["x-content-type-options"]).toBe("nosniff");
  expect(response.headers()["x-frame-options"]).toBe("DENY");
  expect(response.headers()["referrer-policy"]).toBe("strict-origin-when-cross-origin");
});
