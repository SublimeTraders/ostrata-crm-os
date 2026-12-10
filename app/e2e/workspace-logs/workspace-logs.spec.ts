import { expect, test } from "@playwright/test";

import { localeFromProject } from "../helpers/app-pages";
import { ensureFrenchLocale } from "../helpers/french-translation";
import { skipUnlessAuth } from "../helpers/page-load";
import {
  WORKSPACE_LOGS_HEADING,
  WORKSPACE_LOGS_TAB_LABELS,
  workspaceLogsPath,
} from "../helpers/workspace-logs";

async function openWorkspaceLogs(page: import("@playwright/test").Page, locale: "en" | "fr") {
  if (locale === "fr") {
    await ensureFrenchLocale(page);
  }
  await page.goto(workspaceLogsPath(locale), { waitUntil: "domcontentloaded" });
  await expect(page.getByRole("main")).toBeVisible();
  await expect(page.getByTestId("workspace-logs")).toBeVisible();
}

test.describe("Workspace logs (workspace admin)", () => {
  test.beforeEach(({}, testInfo) => {
    skipUnlessAuth(testInfo);
  });

  test("logs page loads with activity tab and filters", async ({ page }, testInfo) => {
    const locale = localeFromProject(testInfo.project.name);
    await openWorkspaceLogs(page, locale);

    await expect(page.getByRole("heading", { name: WORKSPACE_LOGS_HEADING[locale] })).toBeVisible();
    await expect(page.getByTestId("workspace-logs-tab-activity")).toHaveAttribute(
      "aria-selected",
      "true",
    );

    const filters = page.getByTestId("workspace-logs-filters");
    await expect(filters).toBeVisible();
    await expect(filters.locator("select")).toHaveCount(3);
    await expect(filters.locator('input[type="date"]')).toHaveCount(2);
  });

  test("switches between Activity and MCP tabs", async ({ page }, testInfo) => {
    const locale = localeFromProject(testInfo.project.name);
    await openWorkspaceLogs(page, locale);

    await page.getByTestId("workspace-logs-tab-mcp").click();
    await expect(page.getByTestId("workspace-logs-tab-mcp")).toHaveAttribute("aria-selected", "true");

    const filters = page.getByTestId("workspace-logs-filters");
    await expect(filters.locator("select")).toHaveCount(2);
    await expect(filters.locator('input[type="date"]')).toHaveCount(2);

    await page.getByRole("tab", { name: WORKSPACE_LOGS_TAB_LABELS[locale].activity }).click();
    await expect(page.getByTestId("workspace-logs-tab-activity")).toHaveAttribute(
      "aria-selected",
      "true",
    );
  });

  test("export csv button is visible", async ({ page }, testInfo) => {
    const locale = localeFromProject(testInfo.project.name);
    await openWorkspaceLogs(page, locale);

    const exportLabel = locale === "fr" ? /exporter csv/i : /export csv/i;
    await expect(page.getByTestId("workspace-logs-export-csv")).toBeVisible();
    await expect(page.getByTestId("workspace-logs-export-csv")).toHaveText(exportLabel);
  });

  test("refresh keeps page healthy", async ({ page }, testInfo) => {
    const locale = localeFromProject(testInfo.project.name);
    await openWorkspaceLogs(page, locale);

    await page.getByTestId("workspace-logs-refresh").click();
    await expect(page.getByTestId("workspace-logs")).toBeVisible();
    await expect(page.getByText(/^something went wrong$/i)).toHaveCount(0);
  });

  test("selecting an activity row opens detail metadata", async ({ page }, testInfo) => {
    const locale = localeFromProject(testInfo.project.name);
    await openWorkspaceLogs(page, locale);

    const emptyPattern = locale === "fr" ? /aucune activité/i : /no activity logs/i;
    const detail = page.getByTestId("workspace-logs-activity-detail");
    const dataRows = page.getByTestId("workspace-logs").getByRole("table").locator("tbody tr");

    if (await page.getByText(emptyPattern).isVisible()) {
      await expect(detail).toContainText(locale === "fr" ? /métadonnées/i : /metadata/i);
      return;
    }

    await dataRows.first().click();
    await expect(detail.locator("pre")).toBeVisible();
  });

  test("contextual help drawer opens from header and sidebar", async ({ page }, testInfo) => {
    const locale = localeFromProject(testInfo.project.name);
    await openWorkspaceLogs(page, locale);

    const openHelpLabel = locale === "fr" ? /ouvrir l'aide/i : /open help/i;
    await page.getByRole("button", { name: openHelpLabel }).click();
    await expect(page.locator(".setup-help-drawer-panel--open")).toBeVisible();
    await expect(page.locator(".setup-help-drawer-title")).toHaveText(WORKSPACE_LOGS_HEADING[locale]);

    await page.locator(".setup-help-drawer-close").click();
    await expect(page.locator(".setup-help-drawer-panel--open")).toHaveCount(0);

    const sidebarHelp = locale === "fr" ? /aide pour cette page/i : /help for this page/i;
    await page.getByRole("button", { name: sidebarHelp }).click();
    await expect(page.locator(".setup-help-drawer-panel--open")).toBeVisible();
  });

  test("setup sidebar links to logs", async ({ page }, testInfo) => {
    const locale = localeFromProject(testInfo.project.name);
    const settingsPath = locale === "fr" ? "/tableau-de-bord/parametres" : "/dashboard/settings";
    const logsLabel = locale === "fr" ? /^journaux$/i : /^logs$/i;

    if (locale === "fr") {
      await ensureFrenchLocale(page);
    }

    await page.goto(settingsPath, { waitUntil: "domcontentloaded" });
    await page
      .locator(".platform-admin-sidebar-nav")
      .getByRole("link")
      .filter({ hasText: logsLabel })
      .click();
    await page.waitForURL(new RegExp(workspaceLogsPath(locale).replace(/\//g, "\\/")));
    await expect(page.getByTestId("workspace-logs")).toBeVisible();
  });
});
