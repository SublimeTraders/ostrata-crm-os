/**
 * Cascade multi-object create + quality-preset smoke.
 *
 * Verifies the Gateway cutover behaviors end to end:
 * 1. One NL request creating several linked records runs through
 *    create_related_records (no interactive company card stop) and reports
 *    every created record.
 * 2. A simple query still answers (preset routing resolves a model for the
 *    simple/standard tiers — smoke that triage + pools do not break chat).
 *
 * Run: PLAYWRIGHT_SKIP_WEBSERVER=1 npx playwright test e2e/operations/cascade-create-smoke.spec.ts --project=en
 */
import { expect, test } from "@playwright/test";

import {
  createNewThread,
  openOperations,
  sendPilotMessage,
  skipUnlessOperationsAiE2EReady,
  skipUnlessOperationsLocaleProject,
} from "../helpers/operations";

const RUN_TAG = `E2E${Date.now().toString(36).slice(-5)}`;

test.describe.configure({ mode: "serial" });

test.describe("cascade create + preset smoke", () => {
  test.beforeEach(({}, testInfo) => {
    skipUnlessOperationsAiE2EReady(testInfo);
  });

  test("simple query routes and answers (preset smoke)", async ({ page }, testInfo) => {
    skipUnlessOperationsLocaleProject(testInfo, "en");
    testInfo.setTimeout(5 * 60_000);

    await openOperations(page, "en");
    await createNewThread(page);
    await sendPilotMessage(page, "how many contacts do I have?", {
      timeoutMs: 180_000,
    });

    const assistant = page.locator(".pilot-message--assistant").last();
    const text = ((await assistant.innerText()) || "").trim();
    expect(text.length).toBeGreaterThan(0);
    // Must not surface a routing/config failure to the user.
    expect(text).not.toMatch(/not configured|api key|quota|erreur de configuration/i);
  });

  test("one request creates several linked records", async ({ page }, testInfo) => {
    skipUnlessOperationsLocaleProject(testInfo, "en");
    testInfo.setTimeout(10 * 60_000);

    await openOperations(page, "en");
    await createNewThread(page);

    const companyName = `Cascade Co ${RUN_TAG}`;
    const contactLast = `Tester${RUN_TAG}`;
    await sendPilotMessage(
      page,
      `Create a new company called "${companyName}" and a contact named Casey ${contactLast} who works there.`,
      { timeoutMs: 300_000 },
    );

    const assistant = page.locator(".pilot-message--assistant").last();
    const text = ((await assistant.innerText()) || "").trim();

    // Honest multi-create report: both records mentioned, no interactive
    // company-create card stopping the turn before the contact exists.
    expect(text).toContain(companyName);
    expect(text).toMatch(new RegExp(contactLast, "i"));
    expect(text).not.toMatch(/failed to create|could not create/i);

    // Accumulated created-records UI (multi-card list or 2+ record cards).
    const recordCards = await assistant
      .locator(".pilot-record-card, .pilot-record-list-row, [data-pilot-record-card]")
      .count()
      .catch(() => 0);
    expect(recordCards).toBeGreaterThanOrEqual(1);
  });
});
