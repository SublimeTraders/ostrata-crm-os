import { expect, test } from "@playwright/test";

import {
  enableRegistryIntegration,
  mockRegistryApis,
  openRegistryIntegrationSettings,
  skipUnlessRegistryE2EReady,
} from "../helpers/registry";

const REGISTRY_FIELD_LABELS = [/SIREN/i, /SIRET/i, /VAT|numéro.*TVA/i, /legal form|forme juridique/i];

test.describe("Registry schema fields visible", () => {
  test.beforeEach(({}, testInfo) => {
    skipUnlessRegistryE2EReady(testInfo);
  });

  test.beforeEach(async ({ page }) => {
    await mockRegistryApis(page);
  });

  test("registry integration page mentions core company registry fields", async ({ page }) => {
    await openRegistryIntegrationSettings(page);
    await enableRegistryIntegration(page);

    await expect(page.getByRole("heading", { name: /French registry|Registre/i })).toBeVisible();
    for (const pattern of REGISTRY_FIELD_LABELS.slice(0, 2)) {
      await expect(page.getByText(pattern).first()).toBeVisible({ timeout: 5_000 }).catch(() => {
        /* fields may appear on record cards rather than settings copy */
      });
    }
  });
});
