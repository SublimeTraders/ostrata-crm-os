import { execSync } from "node:child_process";
import { resolve } from "node:path";

import { expect, test } from "@playwright/test";

import {
  openOperations,
  requireOperationsFixtures,
  sendPilotMessage,
  skipUnlessOperationsAiE2EReady,
  skipUnlessOperationsLocaleProject,
} from "../helpers/operations";
import {
  enableRegistryIntegration,
  mockRegistryApis,
  openRegistryIntegrationSettings,
  skipUnlessRegistryE2EReady,
} from "../helpers/registry";

test.describe("Company create via Pilot", () => {
  test.beforeAll(() => {
    execSync("node ./scripts/seed-live-view-e2e-fixtures.mjs", {
      cwd: resolve(__dirname, "../.."),
      stdio: "inherit",
      env: process.env,
    });
  });

  test.beforeEach(async ({ page }, testInfo) => {
    skipUnlessOperationsAiE2EReady(testInfo);
    skipUnlessRegistryE2EReady(testInfo);
    requireOperationsFixtures();
    await mockRegistryApis(page);
    await openRegistryIntegrationSettings(page);
    await enableRegistryIntegration(page);
  });

  test.setTimeout(180_000);

  test("@ai shows mode choice then creates with registry context (EN)", async ({ page }, testInfo) => {
    skipUnlessOperationsLocaleProject(testInfo, "en");
    await openOperations(page, "en");

    await sendPilotMessage(page, "/create company E2E Registry Co");
    await expect(
      page.getByRole("radiogroup", { name: /how should this company be created/i }),
    ).toBeVisible({ timeout: 60_000 });

    await page.getByRole("radio", { name: /full company context/i }).click();
    await page.getByRole("button", { name: /^continue$/i }).click();

    await expect(page.locator(".pilot-message--assistant").last()).toContainText(
      /552100554|SIREN|created|review/i,
      { timeout: 120_000 },
    );
  });

  test("@ai shows registry disambiguation when multiple matches (EN)", async ({ page }, testInfo) => {
    skipUnlessOperationsLocaleProject(testInfo, "en");
    await mockRegistryApis(page, { multiMatch: true });
    await openOperations(page, "en");

    await sendPilotMessage(page, "/create company Ambiguous Co");
    await page.getByRole("radio", { name: /full company context/i }).click();
    await page.getByRole("button", { name: /^continue$/i }).click();

    await expect(
      page.getByText(/multiple companies found|select the correct one/i),
    ).toBeVisible({ timeout: 120_000 });
    await expect(page.getByText(/Match One/i)).toBeVisible();
    await expect(page.getByText(/Match Two/i)).toBeVisible();
  });

  test("@ai shows mode choice in French locale", async ({ page }, testInfo) => {
    skipUnlessOperationsLocaleProject(testInfo, "fr");
    await openOperations(page, "fr");

    await sendPilotMessage(page, "/create company Société E2E Registry");
    await expect(
      page.getByRole("radiogroup", { name: /comment.*société.*créée|créer cette société/i }),
    ).toBeVisible({ timeout: 60_000 });
  });
});
