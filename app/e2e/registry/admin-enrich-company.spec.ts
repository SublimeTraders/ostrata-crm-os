import { expect, test } from "@playwright/test";

import {
  enableRegistryIntegration,
  fillRegistryEnrichForm,
  mockRegistryApis,
  openRegistryIntegrationSettings,
  skipUnlessRegistryE2EReady,
} from "../helpers/registry";

test.describe("Registry admin enrich company", () => {
  test.beforeEach(({}, testInfo) => {
    skipUnlessRegistryE2EReady(testInfo);
  });

  test.beforeEach(async ({ page }) => {
    await mockRegistryApis(page);
  });

  test("admin enriches company by SIREN from integration panel", async ({ page }) => {
    const recordId = process.env.PLAYWRIGHT_REGISTRY_COMPANY_RECORD_ID?.trim();
    test.skip(!recordId, "PLAYWRIGHT_REGISTRY_COMPANY_RECORD_ID required for enrich E2E");

    await openRegistryIntegrationSettings(page);
    await enableRegistryIntegration(page);
    await expect(page.getByText(/enabled|activé/i)).toBeVisible({ timeout: 10_000 });

    await fillRegistryEnrichForm(page, { recordId, siren: "552100554" });
    await page.getByRole("button", { name: /enrich from registry|enrichir.*registre/i }).click();

    await expect(
      page.getByText(/registry enrichment completed|enrichissement.*terminé|completed|terminé/i),
    ).toBeVisible({ timeout: 30_000 });
  });
});
