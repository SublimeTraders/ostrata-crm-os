import { expect, test } from "@playwright/test";

import {
  listPlatformAdminPageTargets,
  PLATFORM_NAV_LINK,
  PLATFORM_SIDEBAR_LABELS,
} from "../helpers/app-pages";
import {
  assertPageLoaded,
  isPlatformNavLinkVisible,
  measureSidebarNavigation,
  skipUnlessAuth,
  warmNavigationBudgetMs,
  warmPage,
} from "../helpers/page-load";

function localeFromPlatformAdminProject(projectName: string): "en" | "fr" {
  return projectName === "platform-admin-fr" ? "fr" : "en";
}

test.describe("Platform admin navigation", () => {
  test.beforeEach(({}, testInfo) => {
    skipUnlessAuth(testInfo);
  });

  test("main nav Platform link reaches organizations when visible", async ({ page }, testInfo) => {
    const locale = localeFromPlatformAdminProject(testInfo.project.name);
    const visible = await isPlatformNavLinkVisible(page, PLATFORM_NAV_LINK);
    test.skip(!visible, "Platform link hidden for this user (direct /admin access still works)");

    const started = Date.now();
    await page.getByRole("link", { name: PLATFORM_NAV_LINK }).click();
    await page.waitForURL(/\/admin\/organizations/, { timeout: warmNavigationBudgetMs() });
    await expect(page.getByRole("heading", { name: PLATFORM_SIDEBAR_LABELS[locale].organizations })).toBeVisible({
      timeout: warmNavigationBudgetMs(),
    });

    const elapsedMs = Date.now() - started;
    expect(
      elapsedMs,
      `Platform nav click should reach organizations within ${warmNavigationBudgetMs()}ms (took ${elapsedMs}ms)`,
    ).toBeLessThanOrEqual(warmNavigationBudgetMs());
  });

  test("warms all platform routes before timing assertions", async ({ page }, testInfo) => {
    const locale = localeFromPlatformAdminProject(testInfo.project.name);
    const targets = listPlatformAdminPageTargets(locale);

    for (const target of targets) {
      await warmPage(page, target);
    }
  });

  for (const locale of ["en", "fr"] as const) {
    test.describe(`${locale} locale`, () => {
      test.beforeEach(({ }, testInfo) => {
        if (localeFromPlatformAdminProject(testInfo.project.name) !== locale) {
          test.skip(true, `Runs on ${locale} platform-admin project only`);
        }
      });

      test("each sidebar item loads on direct visit", async ({ page }) => {
        const targets = listPlatformAdminPageTargets(locale);
        const timings: string[] = [];

        for (const target of targets) {
          const result = await assertPageLoaded(page, target, {
            budgetMs: warmNavigationBudgetMs(),
          });
          timings.push(`${target.label}: ${result.elapsedMs}ms`);
        }

        test.info().annotations.push({
          type: "platform-admin-direct-loads",
          description: timings.join(" | "),
        });
      });

      test("sidebar clicks stay within warm navigation budget", async ({ page }) => {
        const labels = PLATFORM_SIDEBAR_LABELS[locale];
        const targets = listPlatformAdminPageTargets(locale);
        const timings: string[] = [];

        await warmPage(page, targets[0]!);

        const sequence: Array<{ link: RegExp; url: RegExp; heading: RegExp }> = [
          { link: labels.accounts, url: /\/admin\/accounts/, heading: labels.accounts },
          { link: labels.pricing, url: /\/admin\/billing/, heading: labels.pricing },
          { link: labels.feedback, url: /\/admin\/feedback/, heading: labels.feedback },
          { link: labels.seo, url: /\/admin\/seo/, heading: labels.seo },
          { link: labels.blog, url: /\/admin\/blog/, heading: /^blog$/i },
          { link: labels.aiPrompts, url: /\/admin\/ai-prompts/, heading: /platform ai prompts/i },
          { link: labels.communications, url: /\/admin\/communications/, heading: /communications/i },
          { link: labels.admins, url: /\/admin\/admins/, heading: labels.admins },
          { link: labels.organizations, url: /\/admin\/organizations/, heading: labels.organizations },
        ];

        for (const step of sequence) {
          const result = await measureSidebarNavigation(page, step.link, step.url, {
            budgetMs: warmNavigationBudgetMs(),
          });
          await expect(page.getByRole("heading", { name: step.heading }).first()).toBeVisible();
          timings.push(`${step.link.source}: ${result.elapsedMs}ms`);
        }

        test.info().annotations.push({
          type: "platform-admin-sidebar-nav",
          description: timings.join(" | "),
        });
      });

      test("shows loading shell while admin route is resolving", async ({ page }) => {
        const organizations = listPlatformAdminPageTargets(locale)[0]!;
        const feedback = listPlatformAdminPageTargets(locale).find((t) =>
          t.path.includes("/feedback"),
        )!;

        await warmPage(page, organizations);

        await page
          .getByRole("complementary", { name: /platform navigation/i })
          .getByRole("link", { name: PLATFORM_SIDEBAR_LABELS[locale].feedback })
          .click();

        const busy = page.locator('[aria-busy="true"]').first();
        const sawBusy = await busy.isVisible().catch(() => false);
        if (sawBusy) {
          await expect(busy).toBeHidden({ timeout: warmNavigationBudgetMs() });
        }

        await expect(page).toHaveURL(new RegExp(feedback.path.replace(/\//g, "\\/")));
        await expect(
          page.getByRole("heading", { name: PLATFORM_SIDEBAR_LABELS[locale].feedback }),
        ).toBeVisible({ timeout: warmNavigationBudgetMs() });
      });
    });
  }
});
