import { expect, type Locator, type Page } from "@playwright/test";

import { localeLabels, type AppLocale } from "@/i18n/config";

export function localeSwitcherGroup(page: Page): Locator {
  return page.getByRole("group", { name: /langue|language/i });
}

export function navLocaleRail(page: Page): Locator {
  return page.locator(".nav-locale-rail");
}

export function localeSwitcherTrigger(page: Page): Locator {
  return localeSwitcherGroup(page).getByRole("button", { expanded: false });
}

export async function openLocaleMenu(page: Page): Promise<void> {
  const switcher = localeSwitcherGroup(page);
  const menuItems = switcher.getByRole("menuitem");
  if (await menuItems.first().isVisible()) {
    return;
  }
  await switcher.getByRole("button").first().click();
  await expect(menuItems.first()).toBeVisible();
}

export async function clickLocale(page: Page, locale: AppLocale): Promise<void> {
  const switcher = localeSwitcherGroup(page);
  const option = switcher.getByRole("menuitem", {
    name: localeLabels[locale],
    exact: true,
  });
  if (!(await option.isVisible())) {
    await switcher.getByRole("button").first().click();
  }
  await option.click();
}

export async function expectNavLocaleSwitcherVisible(page: Page): Promise<void> {
  await expect(navLocaleRail(page)).toBeVisible();
  await expect(localeSwitcherGroup(page)).toBeVisible();
  await expect(localeSwitcherTrigger(page)).toBeVisible();
}

export async function expectNavLocaleSwitcherHidden(page: Page): Promise<void> {
  await expect(navLocaleRail(page)).toHaveCount(0);
}

export async function expectLocaleSwitcherNotInFooter(page: Page): Promise<void> {
  await expect(page.locator("footer").getByRole("group", { name: /langue|language/i })).toHaveCount(
    0,
  );
}
