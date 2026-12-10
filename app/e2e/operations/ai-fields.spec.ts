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

test.describe("operations AI fields", () => {
  test.beforeAll(() => {
    execSync("node ./scripts/seed-live-view-e2e-fixtures.mjs", {
      cwd: resolve(__dirname, "../.."),
      stdio: "inherit",
      env: process.env,
    });
  });

  test.beforeEach(({}, testInfo) => {
    skipUnlessOperationsAiE2EReady(testInfo);
  });

  test("@ai seeded AI fields visible on deal record", async ({ page }, testInfo) => {
    skipUnlessOperationsLocaleProject(testInfo, "en");
    test.setTimeout(180_000);

    const fixtures = requireOperationsFixtures();
    await openOperations(page, "en");
    await sendPilotMessage(
      page,
      `/open deal ${fixtures.anotherDealRecordName}`,
      { timeoutMs: 180_000 },
    );

    await expect(page.getByText("AI Insights", { exact: false }).first()).toBeVisible({
      timeout: 60_000,
    });
    await expect(page.getByText("AI Score", { exact: false }).first()).toBeVisible({
      timeout: 60_000,
    });
  });

  test("@ai contact create triggers AI score field", async ({ page }, testInfo) => {
    skipUnlessOperationsLocaleProject(testInfo, "en");
    test.setTimeout(180_000);

    const uniqueName = `E2E AI Contact ${Date.now()}`;
    await openOperations(page, "en");
    await sendPilotMessage(page, `/create contact ${uniqueName}`, { timeoutMs: 180_000 });

    await expect(page.getByText("AI Score", { exact: false }).first()).toBeVisible({
      timeout: 60_000,
    });
    await expect(page.locator(".pilot-ai-score-bar").first()).toBeVisible({ timeout: 120_000 });
  });

  test("@ai regenerate icon visible on AI field", async ({ page }, testInfo) => {
    skipUnlessOperationsLocaleProject(testInfo, "en");
    test.setTimeout(180_000);

    const fixtures = requireOperationsFixtures();
    await openOperations(page, "en");
    await sendPilotMessage(
      page,
      `/open deal ${fixtures.anotherDealRecordName}`,
      { timeoutMs: 180_000 },
    );

    const regenerate = page.locator(".pilot-ai-field-regenerate").first();
    await expect(regenerate).toBeVisible({ timeout: 60_000 });
    await regenerate.click();
    await expect(page.getByText(/generating|régénération|regenerating/i).first()).toBeVisible({
      timeout: 30_000,
    });
  });

  test("@ai french locale shows localized AI labels", async ({ page }, testInfo) => {
    skipUnlessOperationsLocaleProject(testInfo, "fr");
    test.setTimeout(180_000);

    const fixtures = requireOperationsFixtures();
    await openOperations(page, "fr");
    await sendPilotMessage(
      page,
      `/open deal ${fixtures.anotherDealRecordName}`,
      { timeoutMs: 180_000 },
    );

    await expect(page.getByText("AI Score", { exact: false }).first()).toBeVisible({
      timeout: 60_000,
    });
  });
});
