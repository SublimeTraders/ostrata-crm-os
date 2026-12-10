import { readFileSync } from "node:fs";
import { resolve } from "node:path";

import type { FrameLocator, Locator, Page } from "@playwright/test";

export type LiveViewE2EFixtures = {
  sidebarScrollViewId: string;
  frenchLabelsViewId: string;
  recordListViewId: string;
  frenchChatViewId: string;
  schemaId: string;
  recordId: string;
  recordName: string;
};

const FIXTURES_PATH = resolve(process.cwd(), "e2e/.fixtures.json");

export function loadLiveViewFixtures(): LiveViewE2EFixtures | null {
  try {
    const raw = readFileSync(FIXTURES_PATH, "utf8");
    return JSON.parse(raw) as LiveViewE2EFixtures;
  } catch {
    return null;
  }
}

function hasPilotAiForE2E(): boolean {
  return Boolean(
    process.env.OPENAI_API_KEY?.trim() ||
      process.env.ANTHROPIC_API_KEY?.trim() ||
      process.env.GOOGLE_GENERATIVE_AI_API_KEY?.trim(),
  );
}

export function skipUnlessLiveViewE2EReady(test: { skip: () => void }) {
  if (!process.env.PLAYWRIGHT_TEST_EMAIL || !process.env.PLAYWRIGHT_TEST_PASSWORD) {
    test.skip();
    return;
  }
  if (!loadLiveViewFixtures()) {
    test.skip();
  }
}

export function skipUnlessLiveViewAiE2EReady(test: {
  skip: (condition?: boolean, description?: string) => void;
  project: { name: string };
}) {
  skipUnlessLiveViewE2EReady(test);
  if (test.project.name !== "fr") {
    test.skip(true, "French NL prompt tests run on the fr project only");
    return;
  }
  if (!hasPilotAiForE2E()) {
    test.skip(true, "OPENAI_API_KEY, ANTHROPIC_API_KEY, or GOOGLE_GENERATIVE_AI_API_KEY required");
  }
}

export function requireLiveViewFixtures(): LiveViewE2EFixtures {
  const fixtures = loadLiveViewFixtures();
  if (!fixtures) {
    throw new Error(
      "Missing e2e/.fixtures.json — run: node ./scripts/seed-live-view-e2e-fixtures.mjs",
    );
  }
  return fixtures;
}

export function liveViewFrame(page: Page): FrameLocator {
  return page.frameLocator('[data-live-view-frame] iframe');
}

function localeCookieDomain(): string {
  const baseURL = process.env.PLAYWRIGHT_BASE_URL ?? "http://localhost:3000";
  return new URL(baseURL).hostname;
}

export async function ensureFrenchLocale(page: Page) {
  await page.context().addCookies([
    {
      name: "NEXT_LOCALE",
      value: "fr",
      domain: localeCookieDomain(),
      path: "/",
    },
  ]);
}

export async function openLiveView(
  page: Page,
  viewId: string,
  options?: { locale?: "en" | "fr" },
) {
  const locale = options?.locale ?? "en";
  if (locale === "fr") {
    await ensureFrenchLocale(page);
    await page.goto(`/tableau-de-bord/vues/${viewId}`);
  } else {
    await page.goto(`/dashboard/views/${viewId}`);
  }
  await page.locator('[data-live-view-frame] iframe').waitFor({ state: "attached" });
  await page.waitForTimeout(1500);
}

export async function openFrenchLiveView(page: Page, viewId: string) {
  await openLiveView(page, viewId, { locale: "fr" });
  await page.getByRole("button", { name: /actualiser/i }).waitFor({ state: "visible" });
}

export async function openModifyChatPanel(page: Page) {
  const modifyButton = page.getByRole("button", { name: /chat modifier|modify chat|modifier|modify/i });
  await modifyButton.click();
  const panel = page.locator("[data-live-view-modify-panel]");
  await panel.waitFor({ state: "visible" });
  return panel;
}

export async function sendFrenchChatPrompt(
  page: Page,
  prompt: string,
  options?: { timeoutMs?: number },
) {
  const timeoutMs = options?.timeoutMs ?? 120_000;
  const panel = page.locator("[data-live-view-modify-panel]");
  const textarea = panel.locator("textarea").first();

  await textarea.fill(prompt);
  await panel.getByRole("button", { name: /^(envoyer|send)$/i }).click();

  const workingRow = panel.locator(".pilot-message--assistant .pilot-tool-chip", {
    hasText: "modify_live_view",
  });
  await workingRow.waitFor({ state: "visible", timeout: 10_000 }).catch(() => {
    /* may finish quickly */
  });

  await expectNoChatError(panel);

  await panel
    .locator(".pilot-message--assistant")
    .filter({ hasNot: panel.locator(".pilot-thinking") })
    .last()
    .waitFor({ state: "visible", timeout: timeoutMs });

  await panel.getByRole("button", { name: /^(envoyer|send)$/i }).waitFor({ state: "visible", timeout: timeoutMs });
  await page.waitForTimeout(2000);
}

async function expectNoChatError(panel: Locator) {
  const error = panel.locator('[class*="danger"]');
  if (await error.isVisible().catch(() => false)) {
    const message = (await error.textContent()) ?? "unknown chat error";
    throw new Error(`Live view chat failed: ${message}`);
  }
}

export async function reloadLiveViewFrame(page: Page) {
  await page.getByRole("button", { name: /actualiser|refresh/i }).click();
  await page.waitForTimeout(1500);
}
