import { expect, test } from "@playwright/test";

import {
  auditFrenchPage,
  buildForbiddenEnglishUiStrings,
  ensureFrenchLocale,
  listFrenchDashboardPageTargets,
  listFrenchPublicPageTargets,
} from "../helpers/french-translation";

const forbiddenEnglish = buildForbiddenEnglishUiStrings();

test.beforeEach(({ }, testInfo) => {
  if (testInfo.project.name !== "fr") {
    test.skip(true, "French page translation audit runs on the fr project only");
  }
});

test.describe("French public pages", () => {
  for (const target of listFrenchPublicPageTargets()) {
    test(`${target.label} (${target.path}) has French UI without English leaks`, async ({ page }) => {
      const { leaks, lang } = await auditFrenchPage(page, target, forbiddenEnglish);

      expect(lang, `${target.path} html lang`).toBe("fr");
      expect(
        leaks,
        `${target.path} leaked English UI:\n${leaks.map((item) => `  - ${item}`).join("\n")}`,
      ).toEqual([]);
    });
  }
});

test.describe("French auth page labels", () => {
  test.use({ storageState: { cookies: [], origins: [] } });

  test("login page shows French form labels and buttons", async ({ page }) => {
    await ensureFrenchLocale(page);
    await page.goto("/connexion");
    await expect(page.locator("html")).toHaveAttribute("lang", "fr");
    await expect(page.getByRole("heading", { name: /^connexion$/i })).toBeVisible();
    await expect(page.getByLabel(/^e-mail$/i)).toBeVisible();
    await expect(page.getByLabel(/^mot de passe$/i)).toBeVisible();
    await expect(page.getByRole("button", { name: /^continuer$/i })).toBeVisible();
    await expect(page.getByRole("main").getByRole("link", { name: /créer un compte/i })).toBeVisible();
  });

  test("register page shows French form labels and buttons", async ({ page }) => {
    await ensureFrenchLocale(page);
    await page.goto("/inscription");
    await expect(page.locator("html")).toHaveAttribute("lang", "fr");
    await expect(page.getByRole("heading", { name: /créer un compte/i })).toBeVisible();
    await expect(page.getByLabel(/^prénom$/i)).toBeVisible();
    await expect(page.getByLabel(/^nom$/i)).toBeVisible();
    await expect(page.getByRole("button", { name: /^créer un compte$/i })).toBeVisible();
  });
});

test.describe("French setup and dashboard pages", () => {
  test.beforeEach(({ }, testInfo) => {
    if (!process.env.PLAYWRIGHT_TEST_EMAIL || !process.env.PLAYWRIGHT_TEST_PASSWORD) {
      testInfo.skip(true, "PLAYWRIGHT_TEST_EMAIL and PLAYWRIGHT_TEST_PASSWORD required");
    }
  });

  for (const target of listFrenchDashboardPageTargets()) {
    test(`${target.label} (${target.path}) has French UI without English leaks`, async ({ page }) => {
      const { leaks, lang } = await auditFrenchPage(page, target, forbiddenEnglish);

      expect(lang, `${target.path} html lang`).toBe("fr");
      expect(
        leaks,
        `${target.path} leaked English UI:\n${leaks.map((item) => `  - ${item}`).join("\n")}`,
      ).toEqual([]);
    });
  }

  test("setup nav shows French section titles", async ({ page }) => {
    await ensureFrenchLocale(page);
    const response = await page.goto("/tableau-de-bord/parametres", {
      waitUntil: "domcontentloaded",
    });
    expect(response?.status(), "configure settings should load for admin").toBeLessThan(400);

    await expect(page.locator("html")).toHaveAttribute("lang", "fr");
    await expect(page.getByRole("button", { name: /^configuration$/i })).toBeVisible();
    await expect(page.getByRole("complementary", { name: /navigation configuration/i })).toBeVisible();
    await expect(
      page.getByRole("link", { name: /paramètres de l'espace/i }).first(),
    ).toBeVisible();
    await expect(page.getByRole("link", { name: /^objets\b/i }).first()).toBeVisible();
    await expect(page.getByRole("link", { name: /^intégrations\b/i }).first()).toBeVisible();
  });
});
