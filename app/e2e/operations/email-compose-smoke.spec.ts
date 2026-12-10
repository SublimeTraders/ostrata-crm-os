import { expect, test } from "@playwright/test";

import {
  expectEmailComposePanel,
  expectSendDisabledWithoutGmail,
  loadEmailComposeFixtures,
  openEmailComposeFromRecordCard,
  skipUnlessEmailComposeE2EReady,
  skipUnlessEmailComposeSmokeReady,
} from "../helpers/email-compose";
import { openOperations, sendPilotMessage } from "../helpers/operations";

test.describe("email compose smoke", () => {
  test.beforeEach(({ }, testInfo) => {
    skipUnlessEmailComposeSmokeReady(testInfo);
  });

  test("write email button opens compose panel", async ({ page }, testInfo) => {
    test.setTimeout(120_000);
    const fixtures = loadEmailComposeFixtures()!;
    const locale = testInfo.project.name === "fr" ? "fr" : "en";

    await openOperations(page, locale as "en" | "fr");
    await sendPilotMessage(
      page,
      locale === "fr"
        ? `Ouvre le contact ${fixtures.emailContactName}`
        : `Open contact ${fixtures.emailContactName}`,
      { timeoutMs: 120_000 },
    );

    await openEmailComposeFromRecordCard(page, fixtures.emailContactName!);
    await expectSendDisabledWithoutGmail(page);
  });

  test("cancel closes compose draft", async ({ page }, testInfo) => {
    test.setTimeout(120_000);
    const fixtures = loadEmailComposeFixtures()!;
    const locale = testInfo.project.name === "fr" ? "fr" : "en";

    await openOperations(page, locale as "en" | "fr");
    await sendPilotMessage(
      page,
      locale === "fr"
        ? `Ouvre le contact ${fixtures.emailContactName}`
        : `Open contact ${fixtures.emailContactName}`,
      { timeoutMs: 120_000 },
    );

    await openEmailComposeFromRecordCard(page, fixtures.emailContactName!);
    await page.getByTestId("email-compose-cancel").click();
    await expect(page.getByText(/cancelled|annulée/i)).toBeVisible();
  });
});

test.describe("email compose NL", () => {
  test.beforeEach(({ }, testInfo) => {
    skipUnlessEmailComposeE2EReady(testInfo);
  });

  test("FR NL prefills compose panel fields without auto-send", async ({ page }, testInfo) => {
    test.skip(testInfo.project.name !== "fr", "FR project only");
    test.setTimeout(180_000);
    const fixtures = loadEmailComposeFixtures()!;

    await openOperations(page, "fr");
    await sendPilotMessage(
      page,
      `envois un mail à ${fixtures.emailContactName} pour un email de intro`,
      { timeoutMs: 180_000 },
    );

    const panel = await expectEmailComposePanel(page);
    await expect(page.getByTestId("email-compose-to")).toHaveValue(
      new RegExp(fixtures.emailContactName!, "i"),
    );
    await expect(page.getByTestId("email-compose-instructions")).toHaveValue(/intro/i);
    await expect(page.getByTestId("email-compose-subject")).toHaveValue("");
    await expect(page.getByTestId("email-compose-body")).toHaveValue("");
    await expect(panel.getByTestId("email-compose-send")).toBeVisible();
  });

  test("EN NL opens compose panel without auto-send", async ({ page }, testInfo) => {
    test.skip(testInfo.project.name !== "en", "EN project only");
    test.setTimeout(180_000);
    const fixtures = loadEmailComposeFixtures()!;

    await openOperations(page, "en");
    await sendPilotMessage(
      page,
      `Write a next steps email to ${fixtures.emailContactName}`,
      { timeoutMs: 180_000 },
    );

    const panel = await expectEmailComposePanel(page);
    await expect(page.getByTestId("email-compose-to")).toHaveValue(
      new RegExp(fixtures.emailContactName!, "i"),
    );
    await expect(page.getByTestId("email-compose-instructions")).not.toHaveValue("");
    await expect(page.getByTestId("email-compose-subject")).toHaveValue("");
    await expect(page.getByTestId("email-compose-body")).toHaveValue("");
    await expect(panel.getByTestId("email-compose-send")).toBeVisible();
  });
});
