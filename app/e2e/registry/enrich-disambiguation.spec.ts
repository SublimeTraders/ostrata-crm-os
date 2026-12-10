import { expect, test } from "@playwright/test";

import {
  enableRegistryIntegration,
  fillRegistryEnrichForm,
  mockRegistryApis,
  openRegistryIntegrationSettings,
  skipUnlessRegistryE2EReady,
} from "../helpers/registry";

test.describe("Registry enrich disambiguation", () => {
  test.beforeEach(({}, testInfo) => {
    skipUnlessRegistryE2EReady(testInfo);
  });

  test.beforeEach(async ({ page }) => {
    await mockRegistryApis(page, { multiMatch: true });
  });

  test("@ai shows disambiguation when multiple registry matches", async ({ page }) => {
    await openRegistryIntegrationSettings(page);
    await enableRegistryIntegration(page);

    await fillRegistryEnrichForm(page, { name: "E2E Registry Co" });
    await page.getByRole("button", { name: /enrich from registry|enrichir.*registre/i }).click();

    await expect(
      page.getByText(/multiple registry matches|plusieurs.*correspondances/i),
    ).toBeVisible({ timeout: 30_000 });
  });
});
