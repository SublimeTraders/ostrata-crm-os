import type { Page } from "@playwright/test";
import { expect } from "@playwright/test";

import type { AppLocale } from "@/i18n/config";
import {
  ensureFrenchLocale,
  loadLiveViewFixtures,
  skipUnlessLiveViewE2EReady,
} from "./live-views";

export type OperationsE2EFixtures = {
  dealsSchemaId: string;
  anotherDealRecordId: string;
  anotherDealRecordName: string;
};

function isAiGatewayEnabledForE2E(): boolean {
  const flag = process.env.AI_GATEWAY_ENABLED?.trim().toLowerCase();
  return flag === "1" || flag === "true" || flag === "yes" || flag === "on";
}

function hasPilotAiForE2E(): boolean {
  // Gateway path (preset routing) or any legacy direct provider key.
  if (isAiGatewayEnabledForE2E()) return true;
  return Boolean(
    process.env.OPENAI_API_KEY?.trim() ||
      process.env.ANTHROPIC_API_KEY?.trim() ||
      process.env.GOOGLE_GENERATIVE_AI_API_KEY?.trim(),
  );
}

export function skipUnlessOperationsAiE2EReady(test: {
  skip: (condition?: boolean, description?: string) => void;
}) {
  skipUnlessLiveViewE2EReady(test);
  if (!hasPilotAiForE2E()) {
    test.skip(
      true,
      "AI_GATEWAY_ENABLED, OPENAI_API_KEY, ANTHROPIC_API_KEY, or GOOGLE_GENERATIVE_AI_API_KEY required",
    );
  }
  const fixtures = loadLiveViewFixtures() as OperationsE2EFixtures | null;
  if (!fixtures?.dealsSchemaId || !fixtures?.anotherDealRecordId) {
    test.skip(true, "Missing deals fixtures — run seed-live-view-e2e-fixtures.mjs");
  }
}

export function skipUnlessOperationsLocaleProject(
  test: { skip: (condition?: boolean, description?: string) => void; project: { name: string } },
  locale: AppLocale,
) {
  if (test.project.name !== locale) {
    test.skip(true, `Operations NL tests for ${locale} run on the ${locale} project only`);
  }
}

export function requireOperationsFixtures(): OperationsE2EFixtures {
  const fixtures = loadLiveViewFixtures() as OperationsE2EFixtures | null;
  if (!fixtures?.dealsSchemaId || !fixtures?.anotherDealRecordId) {
    throw new Error(
      "Missing deals fixtures in e2e/.fixtures.json — run: node ./scripts/seed-live-view-e2e-fixtures.mjs",
    );
  }
  return fixtures;
}

export async function openOperations(page: Page, locale: AppLocale) {
  if (locale === "fr") {
    await ensureFrenchLocale(page);
    await page.goto("/tableau-de-bord/operations");
  } else {
    await page.goto("/dashboard/operations");
  }
  await page.locator(".pilot-composer-input").waitFor({ state: "visible" });
}

/** @deprecated Use openOperations(page, "fr") */
export async function openFrenchOperations(page: Page) {
  return openOperations(page, "fr");
}

export async function sendPilotMessage(
  page: Page,
  message: string,
  options?: { timeoutMs?: number },
) {
  const timeoutMs = options?.timeoutMs ?? 120_000;
  const composer = page.locator(".pilot-composer-input");
  await composer.fill(message);
  await page.getByRole("button", { name: /send message|envoyer le message/i }).click();

  const working = page.locator(".pilot-message--assistant .pilot-thinking");
  await working.waitFor({ state: "visible", timeout: 15_000 }).catch(() => {
    /* fast responses skip the thinking row */
  });

  const latestAssistant = page.locator(".pilot-message--assistant").last();
  await latestAssistant.waitFor({ state: "visible", timeout: timeoutMs });
  await latestAssistant
    .locator(".pilot-thinking")
    .waitFor({ state: "hidden", timeout: timeoutMs })
    .catch(() => {
      /* already finished */
    });

  await page.waitForTimeout(1000);
  return latestAssistant;
}

/** @deprecated Use sendPilotMessage */
export async function sendFrenchPilotMessage(
  page: Page,
  message: string,
  options?: { timeoutMs?: number },
) {
  return sendPilotMessage(page, message, options);
}

export async function assistantMessageText(page: Page): Promise<string> {
  return page.locator(".pilot-message--assistant").last().innerText();
}

export async function createNewThread(page: Page) {
  await page.getByRole("button", { name: /new thread|nouveau fil/i }).click();
  await page.locator(".pilot-composer-input").waitFor({ state: "visible" });
}

export async function selectThreadByTitle(page: Page, titlePattern: RegExp | string) {
  const pattern =
    typeof titlePattern === "string" ? new RegExp(titlePattern, "i") : titlePattern;
  await page.locator(".operations-thread-item-main").filter({ hasText: pattern }).first().click();
  await page.locator(".pilot-composer-input").waitFor({ state: "visible" });
}

export async function waitForCreateReviewCard(page: Page, recordName: string) {
  await expect(page.getByText(recordName, { exact: false })).toBeVisible({ timeout: 120_000 });
  await expect(page.getByRole("button", { name: /^cancel$/i })).toBeVisible();
}

export async function clickCreateReviewCancel(page: Page) {
  await page.getByRole("button", { name: /^cancel$/i }).last().click();
}

export async function expectCreateReviewCancelled(page: Page) {
  await expect(page.getByText(/cancelled|annulé/i).first()).toBeVisible({ timeout: 30_000 });
  await expect(page.getByRole("button", { name: /^confirm$/i })).toHaveCount(0);
}
