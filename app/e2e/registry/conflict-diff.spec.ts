import { expect, test } from "@playwright/test";

import {
  enableRegistryIntegration,
  mockRegistryApis,
  openRegistryIntegrationSettings,
  skipUnlessRegistryE2EReady,
} from "../helpers/registry";

test.describe("Registry conflict diff preservation", () => {
  test.beforeEach(({}, testInfo) => {
    skipUnlessRegistryE2EReady(testInfo);
  });

  test.beforeEach(async ({ page }) => {
    await mockRegistryApis(page);
  });

  test("enrich panel documents manual field preservation", async ({ page }) => {
    await openRegistryIntegrationSettings(page);
    await enableRegistryIntegration(page);

    await expect(
      page.getByText(/apply registry fields|appliquer.*registre/i),
    ).toBeVisible();
    await expect(page.getByText(/BODACC|bodacc/i)).toBeVisible();
  });
});
