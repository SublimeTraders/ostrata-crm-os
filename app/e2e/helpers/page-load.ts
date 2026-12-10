import { readFileSync } from "node:fs";
import { resolve } from "node:path";

import { expect, type Page } from "@playwright/test";

import type { AppPageTarget } from "./app-pages";

const FIXTURES_PATH = resolve(process.cwd(), "e2e/.fixtures.json");

export type PageLoadResult = {
  path: string;
  label: string;
  status: number | null;
  elapsedMs: number;
  finalUrl: string;
};

export function hasAuthCredentials(): boolean {
  return Boolean(process.env.PLAYWRIGHT_TEST_EMAIL && process.env.PLAYWRIGHT_TEST_PASSWORD);
}

export function skipUnlessAuth(test: { skip: (condition?: boolean, description?: string) => void }) {
  if (!hasAuthCredentials()) {
    test.skip(true, "PLAYWRIGHT_TEST_EMAIL and PLAYWRIGHT_TEST_PASSWORD required");
  }
}

export function coldLoadBudgetMs(): number {
  const raw = process.env.PLAYWRIGHT_COLD_LOAD_MS;
  const parsed = raw ? Number(raw) : 30_000;
  return Number.isFinite(parsed) ? parsed : 30_000;
}

export function warmNavigationBudgetMs(): number {
  const raw = process.env.PLAYWRIGHT_WARM_NAV_MS;
  const parsed = raw ? Number(raw) : 8_000;
  return Number.isFinite(parsed) ? parsed : 8_000;
}

export function pageLoadBudgetMs(): number {
  const raw = process.env.PLAYWRIGHT_PAGE_LOAD_MS;
  const parsed = raw ? Number(raw) : 12_000;
  return Number.isFinite(parsed) ? parsed : 12_000;
}

export async function assertPageLoaded(
  page: Page,
  target: AppPageTarget,
  options?: { budgetMs?: number },
): Promise<PageLoadResult> {
  const budgetMs = options?.budgetMs ?? pageLoadBudgetMs();
  const started = Date.now();

  const response = await page.goto(target.path, { waitUntil: "domcontentloaded" });
  const status = response?.status() ?? null;

  expect(status, `${target.label} HTTP status`).not.toBeNull();
  expect(status!, `${target.label} (${target.path}) should not error`).toBeLessThan(400);

  if (target.requiresAuth) {
    await expect(page, `${target.label} should stay signed in`).not.toHaveURL(/\/login|\/connexion/);
  }

  await expect(page.getByRole("main")).toBeVisible({ timeout: budgetMs });

  if (target.readySelector) {
    await expect(page.locator(target.readySelector).first()).toBeVisible({ timeout: budgetMs });
  }

  if (target.expectedHeading) {
    await expect(page.getByRole("heading", { name: target.expectedHeading }).first()).toBeVisible({
      timeout: budgetMs,
    });
  }

  await expect(page.getByText(/^something went wrong$/i)).toHaveCount(0);

  const elapsedMs = Date.now() - started;
  expect(
    elapsedMs,
    `${target.label} (${target.path}) loaded in ${elapsedMs}ms (budget ${budgetMs}ms)`,
  ).toBeLessThanOrEqual(budgetMs);

  return {
    path: target.path,
    label: target.label,
    status,
    elapsedMs,
    finalUrl: page.url(),
  };
}

export async function warmPage(page: Page, target: AppPageTarget): Promise<void> {
  const response = await page.goto(target.path, { waitUntil: "domcontentloaded" });
  if (!response || response.status() >= 400) {
    throw new Error(`${target.label} warm-up failed: HTTP ${response?.status() ?? "no response"}`);
  }
  await page.getByRole("main").waitFor({ state: "visible", timeout: 60_000 });
}

export async function measureSidebarNavigation(
  page: Page,
  linkName: RegExp,
  urlPattern: RegExp,
  options?: { budgetMs?: number },
): Promise<PageLoadResult> {
  const budgetMs = options?.budgetMs ?? warmNavigationBudgetMs();
  const started = Date.now();

  const nav = page.getByRole("complementary", { name: /platform navigation/i });
  await nav.getByRole("link", { name: linkName }).click();

  await page.waitForURL(urlPattern, { timeout: budgetMs });
  await expect(page.getByRole("main")).toBeVisible({ timeout: budgetMs });

  const elapsedMs = Date.now() - started;
  expect(elapsedMs, `navigation to ${urlPattern} took ${elapsedMs}ms`).toBeLessThanOrEqual(budgetMs);

  return {
    path: page.url(),
    label: linkName.source,
    status: 200,
    elapsedMs,
    finalUrl: page.url(),
  };
}

export async function isPlatformNavLinkVisible(page: Page, linkName: RegExp): Promise<boolean> {
  await page.goto("/dashboard/operations", { waitUntil: "domcontentloaded" });
  await page.getByRole("main").waitFor({ state: "visible", timeout: 30_000 });
  return page.getByRole("link", { name: linkName }).isVisible();
}

type OptionalFixtures = {
  recordListViewId?: string;
  organizationId?: string;
};

export function loadOptionalNavigationFixtures(): OptionalFixtures | null {
  try {
    const raw = readFileSync(FIXTURES_PATH, "utf8");
    const parsed = JSON.parse(raw) as Record<string, string>;
    return {
      recordListViewId: parsed.recordListViewId,
      organizationId: parsed.organizationId,
    };
  } catch {
    return null;
  }
}
