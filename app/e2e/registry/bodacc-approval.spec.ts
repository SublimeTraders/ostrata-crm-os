import { expect, test } from "@playwright/test";

import {
  enableRegistryIntegration,
  fillRegistryEnrichForm,
  mockRegistryApis,
  openRegistryIntegrationSettings,
  skipUnlessRegistryE2EReady,
} from "../helpers/registry";

test.describe("Registry BODACC approval flow", () => {
  test.beforeEach(({}, testInfo) => {
    skipUnlessRegistryE2EReady(testInfo);
  });

  test.beforeEach(async ({ page }) => {
    await mockRegistryApis(page, { bodaccEvents: true });
  });

  test("BODACC check reports pending events inline on integration panel", async ({ page }) => {
    await openRegistryIntegrationSettings(page);
    await enableRegistryIntegration(page);

    const recordId = process.env.PLAYWRIGHT_REGISTRY_COMPANY_RECORD_ID?.trim();
    test.skip(!recordId, "PLAYWRIGHT_REGISTRY_COMPANY_RECORD_ID required for BODACC E2E");

    await fillRegistryEnrichForm(page, { recordId, siren: "552100554" });
    await page.getByRole("button", { name: /check bodacc|consulter.*bodacc/i }).click();

    await expect(
      page.getByText(/pending|en attente|announcement|annonce/i),
    ).toBeVisible({ timeout: 30_000 });
  });
});
