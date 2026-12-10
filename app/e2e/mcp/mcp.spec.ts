import { expect, test } from "@playwright/test";

import { localeFromProject } from "../helpers/app-pages";
import { ensureFrenchLocale } from "../helpers/french-translation";
import {
  adminApiKeysPath,
  MCP_API_CANDIDATE_PATHS,
  mcpFeaturePath,
  personalMcpPath,
  playwrightApiOrigin,
  resolveMcpApiPath,
} from "../helpers/mcp";
import { skipUnlessAuth } from "../helpers/page-load";

async function preparePublicPage(page: import("@playwright/test").Page, locale: "en" | "fr") {
  if (locale === "fr") {
    await ensureFrenchLocale(page);
  }
}

test.describe("MCP public pages", () => {
  test.use({ storageState: { cookies: [], origins: [] } });

  test("MCP documentation is in the unified API docs", async ({ page }, testInfo) => {
    const locale = localeFromProject(testInfo.project.name);
    await preparePublicPage(page, locale);
    await page.goto("/docs/api#mcp-overview", { waitUntil: "domcontentloaded" });

    const docsMain = page.locator(".api-docs-main");
    await expect(docsMain).toBeVisible();
    await expect(
      docsMain.getByRole("heading", { name: /Overview|Vue d'ensemble/i }),
    ).toBeVisible();
    await expect(docsMain.getByText(/omk_/i).first()).toBeVisible();
    await expect(docsMain.getByText(/\/api\/mcp/i).first()).toBeVisible();
  });

  test("legacy /docs/mcp redirects to unified API docs", async ({ page }, testInfo) => {
    const locale = localeFromProject(testInfo.project.name);
    await preparePublicPage(page, locale);
    await page.goto("/docs/mcp", { waitUntil: "domcontentloaded" });
    await expect(page).toHaveURL(/\/docs\/api#mcp-overview/);
  });

  test("MCP feature page loads without admin API setup copy", async ({ page }, testInfo) => {
    const locale = localeFromProject(testInfo.project.name);
    await preparePublicPage(page, locale);
    await page.goto(mcpFeaturePath(locale), { waitUntil: "domcontentloaded" });

    await expect(page.getByRole("main")).toBeVisible();
    const headline =
      locale === "fr"
        ? /CRM MCP/i
        : /Connect Claude to your CRM/i;
    await expect(page.getByRole("heading", { name: headline })).toBeVisible();
    await expect(page.getByText(/omk_|Personal space → MCP|Espace personnel → MCP/i).first()).toBeVisible();
    await expect(page.getByText(/\/api\/mcp/i).first()).toBeVisible();
  });
});

test.describe("MCP Personal page UI", () => {
  test.beforeEach(({}, testInfo) => {
    skipUnlessAuth(testInfo);
  });

  test("Personal MCP page shows connection flow and client setup", async ({ page }, testInfo) => {
    const locale = localeFromProject(testInfo.project.name);
    await page.goto(personalMcpPath(locale), { waitUntil: "domcontentloaded" });

    await expect(page.getByRole("main")).toBeVisible();
    await expect(page.getByRole("heading", { name: /^MCP$/i })).toBeVisible();
    await expect(
      page.getByRole("button", { name: /Create connection|Créer la connexion/i }),
    ).toBeVisible();
    await expect(page.getByLabel(/Connector name|Nom du connecteur/i)).toBeVisible();
    await expect(
      page.getByRole("heading", { name: /Create your first connection|Créez votre première connexion/i }),
    ).toBeVisible();
    await expect(
      page.getByRole("link", { name: /Open MCP documentation|Ouvrir la documentation MCP/i }),
    ).toHaveAttribute("href", /\/docs\/mcp/);
  });

  test("MCP client setup tabs appear when connections exist", async ({ page }, testInfo) => {
    const locale = localeFromProject(testInfo.project.name);
    await page.goto(personalMcpPath(locale), { waitUntil: "domcontentloaded" });

    const setupHeading = page.getByRole("heading", {
      name: /Client setup|Configuration client/i,
    });
    if (await setupHeading.isVisible()) {
      await expect(page.getByRole("button", { name: /^Claude$/i })).toBeVisible();
      await expect(page.getByText(/Remote MCP server URL|URL du serveur MCP distant/i).first()).toBeVisible();
      await page.getByRole("button", { name: /^Claude Code$/i }).click();
      await expect(
        page.getByText(/omk_ key is not available|clé omk_ n'est plus disponible/i).first(),
      ).toBeVisible();
    } else {
      await expect(
        page.getByRole("heading", {
          name: /Create your first connection|Créez votre première connexion/i,
        }),
      ).toBeVisible();
    }
  });
});

test.describe("MCP product separation", () => {
  test.beforeEach(({}, testInfo) => {
    skipUnlessAuth(testInfo);
  });

  test("admin API keys page has no MCP or omk_ references", async ({ page }, testInfo) => {
    const locale = localeFromProject(testInfo.project.name);
    await page.goto(adminApiKeysPath(locale), { waitUntil: "domcontentloaded" });

    await expect(page.getByRole("main")).toBeVisible();
    await expect(page.getByText(/\bomk_\b/i)).toHaveCount(0);
    await expect(page.getByText(/Model Context Protocol|MCP server|Connect to Claude/i)).toHaveCount(0);
    await expect(page.getByText(/\/api\/mcp/i)).toHaveCount(0);
  });
});

test.describe("MCP API auth", () => {
  test("rejects unauthenticated requests", async ({ request }) => {
    const origin = playwrightApiOrigin();
    const path = await resolveMcpApiPath((url, init) => request.fetch(url, init ?? {}));
    const response = await request.fetch(`${origin}${path}`, { method: "GET" });
    expect(response.status(), `${path} without auth`).toBe(401);
  });

  test("rejects admin osk_ keys", async ({ request }) => {
    const origin = playwrightApiOrigin();
    const path = await resolveMcpApiPath((url, init) => request.fetch(url, init ?? {}));
    const response = await request.fetch(`${origin}${path}`, {
      method: "GET",
      headers: {
        Authorization: "Bearer osk_playwright_fake_admin_key",
      },
    });
    expect(response.status(), `${path} with osk_ key`).toBe(401);
  });

  test("rejects invalid omk_ secrets", async ({ request }) => {
    const origin = playwrightApiOrigin();
    const path = await resolveMcpApiPath((url, init) => request.fetch(url, init ?? {}));
    const response = await request.fetch(`${origin}${path}`, {
      method: "GET",
      headers: {
        Authorization: "Bearer omk_playwright_invalid_secret_key",
      },
    });
    expect(response.status(), `${path} with invalid omk_ key`).toBe(401);
  });

  test("MCP endpoint resolves to a non-404 path", async ({ request }) => {
    const origin = playwrightApiOrigin();
    const statuses = await Promise.all(
      MCP_API_CANDIDATE_PATHS.map(async (path) => {
        const response = await request.fetch(`${origin}${path}`, { method: "GET" });
        return { path, status: response.status() };
      }),
    );
    expect(
      statuses.some((entry) => entry.status !== 404),
      `Expected one of ${MCP_API_CANDIDATE_PATHS.join(", ")} to exist. Got: ${JSON.stringify(statuses)}`,
    ).toBe(true);
  });
});
