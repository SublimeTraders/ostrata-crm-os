import { mkdirSync } from "node:fs";
import { dirname } from "node:path";

import { expect, type Page } from "@playwright/test";

export const PLATFORM_ADMIN_AUTH_FILE = ".auth/platform-admin.json";

export async function assertPlatformAdminRouteAccess(page: Page): Promise<void> {
  const response = await page.goto("/admin/organizations", { waitUntil: "domcontentloaded" });
  const status = response?.status() ?? 0;

  if (status === 404) {
    throw new Error(
      [
        "This account cannot access /admin/organizations (404).",
        "Run: npm run grant:platform-admin -- <your-google-email>",
      ].join(" "),
    );
  }

  expect(status, "platform organizations HTTP status").toBeLessThan(400);
  await expect(page, "platform admin should reach organizations").toHaveURL(/\/admin\/organizations/);
  await expect(page.getByRole("main")).toBeVisible({ timeout: 30_000 });
  await expect(page.locator(".platform-admin-sidebar-nav, .platform-admin-page").first()).toBeVisible({
    timeout: 30_000,
  });
}

export async function savePlatformAdminStorageState(page: Page): Promise<void> {
  mkdirSync(dirname(PLATFORM_ADMIN_AUTH_FILE), { recursive: true });
  await page.context().storageState({ path: PLATFORM_ADMIN_AUTH_FILE });
}
