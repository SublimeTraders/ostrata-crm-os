import type { Page } from "@playwright/test";

import type { AppLocale } from "@/i18n/config";
import {
  loadLiveViewFixtures,
  skipUnlessLiveViewE2EReady,
} from "./live-views";
import { openOperations, sendPilotMessage } from "./operations";

export type EmailComposeE2EFixtures = {
  emailContactRecordId?: string;
  emailContactName?: string;
  emailContactSchemaId?: string;
  emailComposeViewId?: string;
};

function hasPilotAiForE2E(): boolean {
  return Boolean(
    process.env.OPENAI_API_KEY?.trim() ||
      process.env.ANTHROPIC_API_KEY?.trim() ||
      process.env.GOOGLE_GENERATIVE_AI_API_KEY?.trim(),
  );
}

export function loadEmailComposeFixtures(): EmailComposeE2EFixtures | null {
  return loadLiveViewFixtures() as EmailComposeE2EFixtures | null;
}

export function skipUnlessEmailComposeSmokeReady(test: {
  skip: (condition?: boolean, description?: string) => void;
}) {
  skipUnlessLiveViewE2EReady(test);
  const fixtures = loadEmailComposeFixtures();
  if (!fixtures?.emailContactRecordId || !fixtures?.emailContactName) {
    test.skip(true, "Missing email compose fixtures — run seed-live-view-e2e-fixtures.mjs");
  }
}

export function skipUnlessEmailComposeE2EReady(test: {
  skip: (condition?: boolean, description?: string) => void;
}) {
  skipUnlessEmailComposeSmokeReady(test);
  if (!hasPilotAiForE2E()) {
    test.skip(true, "AI API key required for NL email compose tests");
  }
}

export async function expectEmailComposePanel(page: Page) {
  const panel = page.getByTestId("email-compose-panel");
  await panel.waitFor({ state: "visible" });
  await page.getByTestId("email-compose-subject").waitFor({ state: "visible" });
  await page.getByTestId("email-compose-body").waitFor({ state: "visible" });
  return panel;
}

export async function expectSendDisabledWithoutGmail(page: Page) {
  const send = page.getByTestId("email-compose-send");
  await send.waitFor({ state: "visible" });
  if (process.env.PLAYWRIGHT_GMAIL_E2E === "1") {
    return;
  }
  await send.isDisabled();
  await page.getByTestId("email-compose-gmail-connect").waitFor({ state: "visible" });
}

export async function openEmailComposeFromRecordCard(page: Page, contactName: string) {
  const card = page.locator(".pilot-record-card").filter({ hasText: contactName }).first();
  await card.waitFor({ state: "visible" });
  await card.locator(".pilot-record-more-btn").click();
  await page.getByTestId("record-write-email").click();
  return expectEmailComposePanel(page);
}

export async function sendPilotComposeMessage(
  page: Page,
  locale: AppLocale,
  prompt: string,
) {
  await openOperations(page, locale);
  await sendPilotMessage(page, prompt, { timeoutMs: 180_000 });
  return expectEmailComposePanel(page);
}
