import { expect, test } from "@playwright/test";

import {
  listDashboardPageTargets,
  listDynamicAuthenticatedTargets,
  listPlatformAdminPageTargets,
  listPublicPageTargets,
  localeFromProject,
} from "../helpers/app-pages";
import { assertPageLoaded, skipUnlessAuth } from "../helpers/page-load";

function localeFromPlatformAdminProject(projectName: string): "en" | "fr" {
  return projectName === "platform-admin-fr" ? "fr" : "en";
}

test.describe("Public app pages", () => {
  test.use({ storageState: { cookies: [], origins: [] } });

  for (const locale of ["en", "fr"] as const) {
    test.describe(`${locale} locale`, () => {
      test.beforeEach(({ }, testInfo) => {
        if (localeFromProject(testInfo.project.name) !== locale) {
          test.skip(true, `Runs on ${locale} project only`);
        }
      });

      for (const target of listPublicPageTargets(locale)) {
        test(`${target.label} (${target.path}) loads within budget`, async ({ page }) => {
          await assertPageLoaded(page, target);
        });
      }
    });
  }
});

test.describe("Authenticated dashboard pages", () => {
  test.beforeEach(({}, testInfo) => {
    skipUnlessAuth(testInfo);
  });

  for (const locale of ["en", "fr"] as const) {
    test.describe(`${locale} locale`, () => {
      test.beforeEach(({ }, testInfo) => {
        if (localeFromProject(testInfo.project.name) !== locale) {
          test.skip(true, `Runs on ${locale} project only`);
        }
      });

      for (const target of listDashboardPageTargets(locale)) {
        test(`${target.label} loads within budget`, async ({ page }) => {
          await assertPageLoaded(page, target);
        });
      }

      for (const target of listDynamicAuthenticatedTargets(locale)) {
        test(`${target.label} (${target.path}) loads when fixture present`, async ({ page }, testInfo) => {
          if (target.label === "live-view-detail") {
            testInfo.skip(
              !target.path.includes("e2e") && !process.env.PLAYWRIGHT_LIVE_VIEW_ID,
              "live view fixture required in e2e/.fixtures.json",
            );
          }
          if (target.label === "platform-org-detail") {
            testInfo.skip(
              !target.path.match(/[0-9a-f-]{36}/i),
              "organizationId fixture required in e2e/.fixtures.json",
            );
          }
          await assertPageLoaded(page, target);
        });
      }
    });
  }
});

test.describe("Platform admin pages (platform-admin auth)", () => {
  test.beforeEach(({}, testInfo) => {
    if (!testInfo.project.name.startsWith("platform-admin")) {
      test.skip(true, "Uses platform-admin storage state project");
    }
    skipUnlessAuth(testInfo);
  });

  for (const locale of ["en", "fr"] as const) {
    test.describe(`${locale} locale`, () => {
      test.beforeEach(({ }, testInfo) => {
        if (localeFromPlatformAdminProject(testInfo.project.name) !== locale) {
          test.skip(true, `Runs on ${locale} platform-admin project only`);
        }
      });

      for (const target of listPlatformAdminPageTargets(locale)) {
        test(`${target.label} loads within budget`, async ({ page }) => {
          await assertPageLoaded(page, target);
        });
      }
    });
  }
});

test.describe("Core authenticated shell navigation", () => {
  test.beforeEach(({}, testInfo) => {
    skipUnlessAuth(testInfo);
  });

  test("Operations, Views, and Setup entry load from main nav", async ({ page }, testInfo) => {
    const locale = localeFromProject(testInfo.project.name);
    const operationsPath = locale === "fr" ? "/tableau-de-bord/operations" : "/dashboard/operations";
    const viewsPath = locale === "fr" ? "/tableau-de-bord/vues" : "/dashboard/views";
    const settingsPath = locale === "fr" ? "/tableau-de-bord/parametres" : "/dashboard/settings";

    await page.goto(operationsPath, { waitUntil: "domcontentloaded" });
    await expect(page.getByRole("main")).toBeVisible();

    await page.getByRole("link", { name: /^(views|vues)$/i }).click();
    await page.waitForURL(new RegExp(viewsPath.replace(/\//g, "\\/")));
    await expect(page.getByRole("main")).toBeVisible();

    const setupTrigger = page.getByRole("button", { name: /^(setup|configuration)$/i });
    if (await setupTrigger.isVisible()) {
      await setupTrigger.click();
      await page.getByRole("link", { name: /settings|paramètres de l'espace/i }).first().click();
      await page.waitForURL(new RegExp(settingsPath.replace(/\//g, "\\/")));
      await expect(page.getByRole("main")).toBeVisible();
    }
  });

  test("logged-in homepage shows app menu instead of marketing menu", async ({ page }, testInfo) => {
    const locale = localeFromProject(testInfo.project.name);
    const home = locale === "fr" ? "/fr" : "/";
    const operationsLabel = locale === "fr" ? "Opérations" : "Operations";
    const viewsLabel = locale === "fr" ? "Vues" : "Views";
    const featuresLabel = locale === "fr" ? "Fonctionnalités" : "Features";
    const pricingLabel = locale === "fr" ? "Tarifs" : "Pricing";

    await page.goto(home, { waitUntil: "domcontentloaded" });

    const nav = page.locator("nav.nav");
    await expect(nav.getByRole("link", { name: operationsLabel, exact: true })).toBeVisible();
    await expect(nav.getByRole("button", { name: viewsLabel, exact: true })).toBeVisible();
    await expect(nav.getByRole("button", { name: featuresLabel, exact: true })).toHaveCount(0);
    await expect(nav.getByRole("link", { name: pricingLabel, exact: true })).toHaveCount(0);
  });
});

test.describe("Auth gate", () => {
  test.use({ storageState: { cookies: [], origins: [] } });

  test("dashboard redirects unauthenticated users to login", async ({ page }, testInfo) => {
    const locale = localeFromProject(testInfo.project.name);
    const operationsPath = locale === "fr" ? "/tableau-de-bord/operations" : "/dashboard/operations";
    const loginPattern = locale === "fr" ? /\/connexion/ : /\/login/;

    await page.goto(operationsPath, { waitUntil: "domcontentloaded" });
    await expect(page).toHaveURL(loginPattern);
  });
});
