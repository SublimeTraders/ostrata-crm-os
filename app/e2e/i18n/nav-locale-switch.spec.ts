import { expect, test } from "@playwright/test";

import { localeLabels } from "@/i18n/config";
import {
  clickLocale,
  expectLocaleSwitcherNotInFooter,
  expectNavLocaleSwitcherHidden,
  expectNavLocaleSwitcherVisible,
  localeSwitcherGroup,
  localeSwitcherTrigger,
  navLocaleRail,
  openLocaleMenu,
} from "../helpers/locale-switcher";

test.describe("Navbar locale switcher", () => {
  test.use({
    storageState: { cookies: [], origins: [] },
    viewport: { width: 1280, height: 720 },
  });

  test("homepage shows switcher below navbar, not in footer", async ({ page }) => {
    await page.goto("/", { waitUntil: "load" });

    await expectNavLocaleSwitcherVisible(page);
    await expectLocaleSwitcherNotInFooter(page);

    const railBox = await navLocaleRail(page).boundingBox();
    const navBox = await page.locator("nav.nav .nav-bar").boundingBox();
    expect(railBox).not.toBeNull();
    expect(navBox).not.toBeNull();
    expect(railBox!.y).toBeGreaterThanOrEqual(navBox!.y + navBox!.height - 2);
    expect(railBox!.x).toBeGreaterThan(navBox!.width * 0.5);
  });

  test("trigger shows current locale label and circular flag", async ({ page }) => {
    await page.goto("/", { waitUntil: "load" });

    const trigger = localeSwitcherTrigger(page);
    await expect(trigger).toContainText(localeLabels.en);
    await expect(trigger.locator(".locale-switcher-flag-wrap")).toBeVisible();

    const flagStyles = await trigger.locator(".locale-switcher-flag-wrap").evaluate((el) => {
      const style = getComputedStyle(el);
      return {
        borderRadius: style.borderRadius,
        overflow: style.overflow,
      };
    });
    expect(flagStyles.borderRadius).toMatch(/50%/);
    expect(flagStyles.overflow).toBe("hidden");
  });

  test("dropdown lists both locales and closes on Escape", async ({ page }) => {
    await page.goto("/", { waitUntil: "load" });

    await openLocaleMenu(page);

    const switcher = localeSwitcherGroup(page);
    await expect(switcher.getByRole("menuitem", { name: localeLabels.en, exact: true })).toBeVisible();
    await expect(switcher.getByRole("menuitem", { name: localeLabels.fr, exact: true })).toBeVisible();

    await page.keyboard.press("Escape");
    await expect(switcher.getByRole("menuitem")).toHaveCount(0);
  });

  test("French homepage trigger shows Français", async ({ page }) => {
    await page.goto("/fr", { waitUntil: "load" });
    await expect(localeSwitcherTrigger(page)).toContainText(localeLabels.fr);
  });

  test("marketing page keeps switcher below navbar", async ({ page }) => {
    await page.goto("/features/operations", { waitUntil: "load" });

    await expectNavLocaleSwitcherVisible(page);
    await expectLocaleSwitcherNotInFooter(page);
  });

  test("switcher hides while features mega menu is open", async ({ page }) => {
    await page.goto("/", { waitUntil: "load" });

    await page.getByRole("button", { name: /^features$/i }).click();
    await expect(page.locator(".nav-mega-panel")).toBeVisible();
    await expectNavLocaleSwitcherHidden(page);

    await page.keyboard.press("Escape");
    await expectNavLocaleSwitcherVisible(page);
  });

  test("English homepage switches to French from navbar", async ({ page }) => {
    await page.goto("/", { waitUntil: "load" });
    await expect(page.locator("html")).toHaveAttribute("lang", "en");

    await Promise.all([
      page.waitForURL((url) => new URL(url).pathname === "/fr"),
      clickLocale(page, "fr"),
    ]);

    await expect(page.locator("html")).toHaveAttribute("lang", "fr");
    await expect(page.getByRole("main")).toBeVisible();
    await expect(page.getByText(/404|not found/i)).toHaveCount(0);
  });
});
