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

const FRENCH_UPDATE_PROMPT = "mets à jour E2E NL another deal montant 2000";

test.beforeEach(({}, testInfo) => {
  skipUnlessOperationsAiE2EReady(testInfo);
  skipUnlessOperationsLocaleProject(testInfo, "fr");
});

test.describe("operations french natural language update", () => {
  test.beforeAll(() => {
    execSync("node ./scripts/seed-live-view-e2e-fixtures.mjs", {
      cwd: resolve(__dirname, "../.."),
      stdio: "inherit",
      env: process.env,
    });
  });

  test.setTimeout(180_000);

  test("updates a deal from French NL and links to the record", async ({ page }) => {
    const fixtures = requireOperationsFixtures();
    await openOperations(page, "fr");

    const assistant = await sendPilotMessage(page, FRENCH_UPDATE_PROMPT);
    const text = await assistant.innerText();

    expect(text).toMatch(/E2E NL another deal/i);
    expect(text).toMatch(/2000|2[\s\u00a0]?000/);
    expect(text).toMatch(/liste affichée peut être obsolète|obsolète/i);

    const recordLink = assistant.locator("a").filter({ hasText: /E2E NL another deal/i });
    await expect(recordLink).toBeVisible();
    await expect(recordLink).toHaveAttribute("href", new RegExp(fixtures.anotherDealRecordId));

    await recordLink.click();

    const openedRecord = page
      .locator(".pilot-message--assistant")
      .last()
      .locator(".pilot-record-card--expanded");
    await expect(openedRecord).toBeVisible({ timeout: 20_000 });
    await expect(openedRecord.locator(".pilot-record-card-name")).toHaveText(
      fixtures.anotherDealRecordName,
    );

    const amountInput = openedRecord
      .locator('[name="amount"], [data-field-api="amount"] input')
      .first();
    if (await amountInput.count()) {
      await expect(amountInput).toHaveValue(/2000/);
    } else {
      await expect(openedRecord.locator(".pilot-record-card-meta")).toContainText("2000");
    }
  });
});
