import { expect, test } from "@playwright/test";

import { clickLocale } from "../helpers/locale-switcher";

test.describe("Homepage locale switcher", () => {
  test.use({
    storageState: { cookies: [], origins: [] },
    viewport: { width: 1280, height: 720 },
  });

  test("English homepage switches to French without 404", async ({ page }) => {
    const response = await page.goto("/", { waitUntil: "load" });
    expect(response?.status(), "English homepage should load").toBeLessThan(400);
    await expect(page.locator("html")).toHaveAttribute("lang", "en");

    await Promise.all([
      page.waitForURL((url) => new URL(url).pathname === "/fr"),
      clickLocale(page, "fr"),
    ]);

    await expect(page.locator("html")).toHaveAttribute("lang", "fr");
    await expect(page.getByRole("main")).toBeVisible();
    await expect(page.getByText(/404|not found/i)).toHaveCount(0);
  });

  test("French homepage switches to English without 404", async ({ page }) => {
    const response = await page.goto("/fr", { waitUntil: "load" });
    expect(response?.status(), "French homepage should load").toBeLessThan(400);
    await expect(page.locator("html")).toHaveAttribute("lang", "fr");

    await Promise.all([
      page.waitForURL((url) => new URL(url).pathname === "/"),
      clickLocale(page, "en"),
    ]);

    await expect(page.locator("html")).toHaveAttribute("lang", "en");
    await expect(page.getByRole("main")).toBeVisible();
    await expect(page.getByText(/404|not found/i)).toHaveCount(0);
  });

  test("round-trip EN → FR → EN stays on homepage", async ({ page }) => {
    await page.goto("/", { waitUntil: "load" });

    await Promise.all([
      page.waitForURL((url) => new URL(url).pathname === "/fr"),
      clickLocale(page, "fr"),
    ]);

    await Promise.all([
      page.waitForURL((url) => new URL(url).pathname === "/"),
      clickLocale(page, "en"),
    ]);

    await expect(page.locator("html")).toHaveAttribute("lang", "en");
    expect(new URL(page.url()).pathname).toBe("/");
  });
});
