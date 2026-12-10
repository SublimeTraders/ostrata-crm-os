import { expect, test } from "@playwright/test";

import { clickLocale } from "../helpers/locale-switcher";

test.describe("Marketing page locale switcher", () => {
  test.use({
    storageState: { cookies: [], origins: [] },
    viewport: { width: 1280, height: 720 },
  });

  test("feature page switches locale without literal [slug] 404", async ({ page }) => {
    const response = await page.goto("/features/operations", {
      waitUntil: "load",
    });
    expect(response?.status()).toBeLessThan(400);

    await Promise.all([
      page.waitForURL((url) => new URL(url).pathname.includes("fonctionnalites")),
      clickLocale(page, "fr"),
    ]);

    const path = new URL(page.url()).pathname;
    expect(path).toContain("fonctionnalites");
    expect(path).not.toContain("[slug]");
    await expect(page.locator("html")).toHaveAttribute("lang", "fr");
    await expect(page.getByText(/404|not found/i)).toHaveCount(0);
  });

  test("use-case page switches locale without literal [slug] 404", async ({ page }) => {
    const response = await page.goto("/use-cases/manage-deal-pipeline", {
      waitUntil: "load",
    });
    expect(response?.status()).toBeLessThan(400);

    await Promise.all([
      page.waitForURL((url) => new URL(url).pathname.includes("cas-d-usage")),
      clickLocale(page, "fr"),
    ]);

    const path = new URL(page.url()).pathname;
    expect(path).toContain("cas-d-usage");
    expect(path).not.toContain("[slug]");
    await expect(page.locator("html")).toHaveAttribute("lang", "fr");
    await expect(page.getByText(/404|not found/i)).toHaveCount(0);
  });
});
