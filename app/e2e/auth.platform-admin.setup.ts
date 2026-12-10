import { test as setup } from "@playwright/test";

import {
  assertPlatformAdminRouteAccess,
  savePlatformAdminStorageState,
} from "./helpers/platform-admin-auth";

setup("authenticate platform admin", async ({ page }) => {
  const email =
    process.env.PLAYWRIGHT_PLATFORM_ADMIN_EMAIL?.trim() ||
    process.env.PLAYWRIGHT_TEST_EMAIL?.trim();
  const password =
    process.env.PLAYWRIGHT_PLATFORM_ADMIN_PASSWORD?.trim() ||
    process.env.PLAYWRIGHT_TEST_PASSWORD?.trim();

  if (!email || !password) {
    setup.skip(
      true,
      "Password auth: set PLAYWRIGHT_PLATFORM_ADMIN_EMAIL/PASSWORD or PLAYWRIGHT_TEST_EMAIL/PASSWORD. For Google admins use npm run test:e2e:platform-admin:google",
    );
    return;
  }

  await page.goto("/login");
  await page.getByLabel(/email/i).fill(email);
  await page.getByLabel(/password/i).fill(password);
  await page
    .locator("form[action]")
    .filter({ has: page.getByLabel(/password/i) })
    .getByRole("button", { name: /^continue$/i })
    .click();

  await page.waitForURL(/\/dashboard/, { timeout: 60_000 });

  await assertPlatformAdminRouteAccess(page);
  await savePlatformAdminStorageState(page);
});
