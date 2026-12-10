import { expect, test } from "@playwright/test";

import { mockRegistryApis, openRegistryIntegrationSettings, skipUnlessRegistryE2EReady } from "../helpers/registry";

test.describe("Registry integration disabled message", () => {
  test.beforeEach(({}, testInfo) => {
    skipUnlessRegistryE2EReady(testInfo);
  });

  test.beforeEach(async ({ page }) => {
    await mockRegistryApis(page);
  });

  test("shows enable toggle on settings page", async ({ page }) => {
    await openRegistryIntegrationSettings(page);
    await expect(page.locator('input[type="checkbox"]').first()).toBeVisible();
  });
});
