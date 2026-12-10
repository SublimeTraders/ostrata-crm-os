import { execSync } from "node:child_process";
import { resolve } from "node:path";

import { expect, test } from "@playwright/test";

import {
  assistantMessageText,
  clickCreateReviewCancel,
  createNewThread,
  expectCreateReviewCancelled,
  openOperations,
  selectThreadByTitle,
  sendPilotMessage,
  skipUnlessOperationsAiE2EReady,
  skipUnlessOperationsLocaleProject,
  waitForCreateReviewCard,
} from "../helpers/operations";

test.describe("operations multithread and create cancel", () => {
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

  test("@ai cancel after /create persists across thread switch", async ({ page }, testInfo) => {
    skipUnlessOperationsLocaleProject(testInfo, "en");
    test.setTimeout(180_000);

    const uniqueName = `E2E Cancel ${Date.now()}`;
    await openOperations(page, "en");
    await sendPilotMessage(page, `/create contact ${uniqueName}`, { timeoutMs: 180_000 });
    await waitForCreateReviewCard(page, uniqueName);

    await clickCreateReviewCancel(page);
    await expectCreateReviewCancelled(page);

    await createNewThread(page);
    await selectThreadByTitle(page, /E2E Cancel|contact/i);

    await expectCreateReviewCancelled(page);
    await expect(page.getByText(/Record not found or could not be deleted/i)).toHaveCount(0);
  });

  test("@ai slash command responds while another thread is in flight", async ({ page }, testInfo) => {
    skipUnlessOperationsLocaleProject(testInfo, "en");
    test.setTimeout(180_000);

    await openOperations(page, "en");
    await createNewThread(page);

    const composer = page.locator(".pilot-composer-input");
    await composer.fill("Summarize everything you know about our CRM objects in detail.");
    await page.getByRole("button", { name: /send message/i }).click();
    await page.locator(".pilot-thinking").first().waitFor({ state: "visible", timeout: 15_000 });

    await createNewThread(page);
    const started = Date.now();
    await sendPilotMessage(page, "/list contacts", { timeoutMs: 60_000 });
    const elapsedMs = Date.now() - started;

    expect(elapsedMs).toBeLessThan(45_000);
    const text = await assistantMessageText(page);
    expect(text.toLowerCase()).toMatch(/contact/);
  });

  test("@ai create view of companies does not start company create flow", async ({ page }, testInfo) => {
    skipUnlessOperationsLocaleProject(testInfo, "en");
    test.setTimeout(180_000);

    await openOperations(page, "en");
    await sendPilotMessage(page, "create a view of my companies", { timeoutMs: 180_000 });

    await expect(
      page.getByRole("radiogroup", { name: /how should this company be created/i }),
    ).toHaveCount(0);

    const text = await assistantMessageText(page);
    expect(text.toLowerCase()).toMatch(/view|table|companies/);
  });
});
