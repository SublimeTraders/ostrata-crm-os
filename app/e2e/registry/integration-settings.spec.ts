import { expect, test } from "@playwright/test";

import {
  enableRegistryIntegration,
  mockRegistryApis,
  openRegistryIntegrationSettings,
  skipUnlessRegistryE2EReady,
} from "../helpers/registry";

test.describe("Registry integration settings", () => {
  test.beforeEach(({}, testInfo) => {
    skipUnlessRegistryE2EReady(testInfo);
  });

  test.beforeEach(async ({ page }) => {
    await mockRegistryApis(page);
  });

  test("admin can open registry integration page", async ({ page }) => {
    await openRegistryIntegrationSettings(page);
    await expect(page.getByRole("heading", { name: /French registry|Registre/i })).toBeVisible();
  });

  test("admin can enable registry integration", async ({ page }) => {
    await openRegistryIntegrationSettings(page);
    await enableRegistryIntegration(page);
    await expect(page.getByText(/enabled|activé/i)).toBeVisible({ timeout: 10000 });
  });
});
