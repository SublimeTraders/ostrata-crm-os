import { expect, test } from "@playwright/test";

import { localeFromProject } from "../helpers/app-pages";
import { ensureFrenchLocale } from "../helpers/french-translation";
import { skipUnlessAuth } from "../helpers/page-load";
import {
  WORKSPACE_EXPORT_HEADING,
  workspaceExportPath,
} from "../helpers/workspace-export";

test.describe("Workspace data export (workspace admin)", () => {
  test.beforeEach(({}, testInfo) => {
    skipUnlessAuth(testInfo);
  });

  test("export page loads with export controls", async ({ page }, testInfo) => {
    const locale = localeFromProject(testInfo.project.name);
    if (locale === "fr") {
      await ensureFrenchLocale(page);
    }

    await page.goto(workspaceExportPath(locale), { waitUntil: "domcontentloaded" });
    await expect(page.getByRole("main")).toBeVisible();
    await expect(page.getByTestId("workspace-data-export")).toBeVisible();
    await expect(
      page.getByRole("heading", { name: WORKSPACE_EXPORT_HEADING[locale], exact: true }),
    ).toBeVisible();

    const exportNowLabel = locale === "fr" ? /exporter maintenant/i : /export now/i;
    await expect(page.getByTestId("workspace-export-tab-export-now")).toBeVisible();
    await expect(page.getByTestId("workspace-export-tab-schedule")).toBeVisible();
    await expect(page.getByRole("button", { name: exportNowLabel })).toBeVisible();
    await expect(page.locator("#export-now-encoding")).toBeVisible();

    await page.getByTestId("workspace-export-tab-schedule").click();
    await expect(page.locator("#export-schedule-encoding")).toBeVisible();
    await expect(page.locator("#export-frequency")).toBeVisible();
  });
});
