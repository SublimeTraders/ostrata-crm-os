import { expect, test } from "@playwright/test";

import {
  enableRegistryIntegration,
  mockRegistryApis,
  openRegistryIntegrationSettings,
  skipUnlessRegistryE2EReady,
} from "../helpers/registry";

test.describe("Registry dirigeants import", () => {
  test.beforeEach(({}, testInfo) => {
    skipUnlessRegistryE2EReady(testInfo);
  });

  test.beforeEach(async ({ page }) => {
    await mockRegistryApis(page);
  });

  test("integration panel exposes enrich action for dirigeants-capable lookup", async ({ page }) => {
    await openRegistryIntegrationSettings(page);
    await enableRegistryIntegration(page);

    await expect(
      page.getByRole("button", { name: /enrich from registry|enrichir depuis le registre/i }),
    ).toBeVisible();
    await expect(page.getByLabel(/SIREN/i)).toBeVisible();
  });
});
