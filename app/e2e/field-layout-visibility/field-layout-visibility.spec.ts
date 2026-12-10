import { execSync } from "node:child_process";
import { resolve } from "node:path";

import { expect, test } from "@playwright/test";

import { localeFromProject } from "../helpers/app-pages";
import { ensureFrenchLocale } from "../helpers/french-translation";
import {
  LAYOUT_SEARCH_MARKER,
  LAYOUT_VISIBILITY_LABELS,
  expectLayoutVisibilityShown,
  layoutVisibilityToggle,
  openObjectConfigurePage,
  requireFieldLayoutVisibilityFixtures,
  setLayoutVisibilityShown,
  skipUnlessFieldLayoutVisibilityE2EReady,
} from "../helpers/field-layout-visibility";
import {
  openLiveView,
  requireLiveViewFixtures,
  skipUnlessLiveViewE2EReady,
} from "../helpers/live-views";
import { liveViewFrame } from "../helpers/live-views";
import {
  openOperations,
  sendPilotMessage,
  skipUnlessOperationsAiE2EReady,
} from "../helpers/operations";
import { skipUnlessAuth } from "../helpers/page-load";

test.describe.configure({ mode: "serial" });

test.describe("Field layout visibility (OS-42)", () => {
  test.beforeAll(() => {
    execSync("node ./scripts/seed-live-view-e2e-fixtures.mjs", {
      cwd: resolve(__dirname, "../.."),
      stdio: "inherit",
      env: process.env,
    });
  });

  test.beforeEach(({}, testInfo) => {
    skipUnlessAuth(testInfo);
    skipUnlessFieldLayoutVisibilityE2EReady(testInfo);
  });

  test("setup toggles optional field visibility and persists after reload", async ({
    page,
  }, testInfo) => {
    const locale = localeFromProject(testInfo.project.name);
    const fixtures = requireFieldLayoutVisibilityFixtures();
    await openObjectConfigurePage(page, locale, fixtures.objectSchemaId);

    await expect(page.getByRole("columnheader", { name: LAYOUT_VISIBILITY_LABELS[locale].showInLayoutColumn })).toBeVisible();

    const optionalToggle = layoutVisibilityToggle(page, fixtures.optionalFieldApiName);
    await expect(optionalToggle).toBeVisible();
    await expect(optionalToggle).toBeEnabled();

    await setLayoutVisibilityShown(optionalToggle, true);
    await expectLayoutVisibilityShown(optionalToggle, true);

    await setLayoutVisibilityShown(optionalToggle, false);
    await expectLayoutVisibilityShown(optionalToggle, false);

    await page.reload({ waitUntil: "domcontentloaded" });
    await expectLayoutVisibilityShown(
      layoutVisibilityToggle(page, fixtures.optionalFieldApiName),
      false,
    );
  });

  test("setup disables required field layout toggle with hint", async ({ page }, testInfo) => {
    const locale = localeFromProject(testInfo.project.name);
    const fixtures = requireFieldLayoutVisibilityFixtures();
    await openObjectConfigurePage(page, locale, fixtures.objectSchemaId);

    const requiredToggle = layoutVisibilityToggle(page, fixtures.requiredFieldApiName);
    await expect(requiredToggle).toBeVisible();
    await expect(requiredToggle).toBeDisabled();
    await expect(page.getByTestId("field-layout-visibility-required-hint").first()).toBeVisible();
  });

  test("operations hides optional field from expanded record card", async ({ page }, testInfo) => {
    skipUnlessOperationsAiE2EReady(testInfo);
    const locale = localeFromProject(testInfo.project.name);
    const fixtures = requireFieldLayoutVisibilityFixtures();

    await openOperations(page, locale);
    const assistant = await sendPilotMessage(
      page,
      `open deal ${fixtures.recordName}`,
      { timeoutMs: 120_000 },
    );

    const recordCard = assistant.locator(".pilot-record-card--expanded");
    await expect(recordCard).toBeVisible({ timeout: 30_000 });
    await expect(recordCard.getByText(/^description$/i)).toHaveCount(0);
  });

  test("operations search still matches hidden field values", async ({ page }, testInfo) => {
    skipUnlessOperationsAiE2EReady(testInfo);
    const locale = localeFromProject(testInfo.project.name);
    const fixtures = requireFieldLayoutVisibilityFixtures();

    await openOperations(page, locale);
    await sendPilotMessage(
      page,
      `update deal ${fixtures.recordName} description to ${LAYOUT_SEARCH_MARKER}`,
      { timeoutMs: 120_000 },
    );

    const searchAssistant = await sendPilotMessage(
      page,
      `find deals about ${LAYOUT_SEARCH_MARKER}`,
      { timeoutMs: 120_000 },
    );

    await expect(searchAssistant).toContainText(fixtures.recordName);
  });

  test("live view edit sidebar omits hidden optional field", async ({ page }, testInfo) => {
    skipUnlessLiveViewE2EReady(testInfo);
    requireFieldLayoutVisibilityFixtures();
    const liveFixtures = requireLiveViewFixtures();
    await openLiveView(page, liveFixtures.sidebarScrollViewId);

    const frame = liveViewFrame(page);
    await frame.getByRole("button", { name: /edit record/i }).click();

    const sidebar = frame.locator(".ostrata-record-sidebar");
    await expect(sidebar).toBeVisible();
    await expect(sidebar.getByText(/^description$/i)).toHaveCount(0);
  });

  test("restore optional field visibility in setup", async ({ page }, testInfo) => {
    const locale = localeFromProject(testInfo.project.name);
    const fixtures = requireFieldLayoutVisibilityFixtures();
    await openObjectConfigurePage(page, locale, fixtures.objectSchemaId);

    const optionalToggle = layoutVisibilityToggle(page, fixtures.optionalFieldApiName);
    await setLayoutVisibilityShown(optionalToggle, true);
    await expectLayoutVisibilityShown(optionalToggle, true);

    if (locale === "fr") {
      await ensureFrenchLocale(page);
    }
  });
});
