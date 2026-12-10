import { mkdirSync } from "node:fs";
import { dirname } from "node:path";

import { test as setup, expect } from "@playwright/test";

const authFile = ".auth/user.json";

setup("authenticate test user", async ({ page }) => {
  const email = process.env.PLAYWRIGHT_TEST_EMAIL;
  const password = process.env.PLAYWRIGHT_TEST_PASSWORD;

  if (!email || !password) {
    setup.skip(true, "PLAYWRIGHT_TEST_EMAIL and PLAYWRIGHT_TEST_PASSWORD are required");
    return;
  }

  mkdirSync(dirname(authFile), { recursive: true });

  await page.goto("/login");
  await page.getByLabel(/email/i).fill(email);
  await page.getByLabel(/password/i).fill(password);
  await page.locator('form[action]').filter({ has: page.getByLabel(/password/i) }).getByRole("button", { name: /^continue$/i }).click();

  await page.waitForURL(/\/dashboard/, { timeout: 60_000 });
  await expect(page).toHaveURL(/\/dashboard/);

  await page.context().storageState({ path: authFile });
});
