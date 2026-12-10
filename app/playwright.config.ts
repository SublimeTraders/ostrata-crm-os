import { readFileSync } from "node:fs";
import { resolve } from "node:path";

import { defineConfig, devices } from "@playwright/test";

function loadEnvLocal() {
  const path = resolve(__dirname, ".env.local");
  try {
    const raw = readFileSync(path, "utf8");
    for (const line of raw.split("\n")) {
      const trimmed = line.trim();
      if (!trimmed || trimmed.startsWith("#")) continue;
      const eq = trimmed.indexOf("=");
      if (eq === -1) continue;
      const key = trimmed.slice(0, eq).trim();
      let value = trimmed.slice(eq + 1).trim();
      if (
        (value.startsWith('"') && value.endsWith('"')) ||
        (value.startsWith("'") && value.endsWith("'"))
      ) {
        value = value.slice(1, -1);
      }
      if (!(key in process.env)) process.env[key] = value;
    }
  } catch {
    /* optional */
  }
}

loadEnvLocal();

const baseHost = process.env.PLAYWRIGHT_BASE_URL ?? "http://localhost:3000";
const hasE2EAuth = Boolean(
  process.env.PLAYWRIGHT_TEST_EMAIL && process.env.PLAYWRIGHT_TEST_PASSWORD,
);
const hasPlatformAdminAuth = Boolean(
  (process.env.PLAYWRIGHT_PLATFORM_ADMIN_EMAIL && process.env.PLAYWRIGHT_PLATFORM_ADMIN_PASSWORD) ||
    hasE2EAuth,
);
const useGooglePlatformAdminAuth = process.env.PLAYWRIGHT_PLATFORM_ADMIN_USE_GOOGLE === "1";

export default defineConfig({
  testDir: "./e2e",
  fullyParallel: false,
  forbidOnly: Boolean(process.env.CI),
  retries: process.env.CI ? 2 : 0,
  workers: 1,
  reporter: [["list"]],
  timeout: 90_000,
  expect: { timeout: 15_000 },
  use: {
    baseURL: `${baseHost}/en`,
    trace: "on-first-retry",
    screenshot: "only-on-failure",
    video: "retain-on-failure",
  },
  projects: [
    ...(hasE2EAuth
      ? [
          {
            name: "setup",
            testMatch: /auth\.setup\.ts/,
            use: {
              baseURL: `${baseHost}/en`,
            },
          },
        ]
      : []),
    ...(hasPlatformAdminAuth || process.env.PLAYWRIGHT_PLATFORM_ADMIN_EMAIL
      ? [
          {
            name: "platform-admin-setup",
            testMatch: useGooglePlatformAdminAuth
              ? /auth\.platform-admin-google\.setup\.ts/
              : /auth\.platform-admin\.setup\.ts/,
            use: {
              baseURL: `${baseHost}/en`,
            },
          },
        ]
      : []),
    {
      name: "en",
      dependencies: hasE2EAuth ? ["setup"] : [],
      testMatch: [
        /(?:live-views|operations|i18n|mcp|workspace-logs|registry)\/.*\.spec\.ts/,
        /navigation\/all-pages\.spec\.ts/,
        /setup-guide\.spec\.ts/,
      ],
      use: {
        ...devices["Desktop Chrome"],
        baseURL: `${baseHost}/en`,
        ...(hasE2EAuth ? { storageState: ".auth/user.json" } : {}),
      },
    },
    {
      name: "fr",
      dependencies: hasE2EAuth ? ["setup"] : [],
      testMatch: [
        /(?:live-views|operations|i18n|mcp|workspace-logs|registry)\/.*\.spec\.ts/,
        /navigation\/all-pages\.spec\.ts/,
        /setup-guide\.spec\.ts/,
      ],
      use: {
        ...devices["Desktop Chrome"],
        baseURL: `${baseHost}/fr`,
        ...(hasE2EAuth ? { storageState: ".auth/user.json" } : {}),
      },
    },
    {
      name: "platform-admin",
      dependencies:
        hasPlatformAdminAuth || process.env.PLAYWRIGHT_PLATFORM_ADMIN_EMAIL
          ? ["platform-admin-setup"]
          : [],
      testMatch: [
        /navigation\/platform-admin-navigation\.spec\.ts/,
        /navigation\/all-pages\.spec\.ts/,
      ],
      use: {
        ...devices["Desktop Chrome"],
        baseURL: `${baseHost}/en`,
        ...(hasPlatformAdminAuth || process.env.PLAYWRIGHT_PLATFORM_ADMIN_EMAIL
          ? { storageState: ".auth/platform-admin.json" }
          : {}),
      },
    },
    {
      name: "platform-admin-fr",
      dependencies:
        hasPlatformAdminAuth || process.env.PLAYWRIGHT_PLATFORM_ADMIN_EMAIL
          ? ["platform-admin-setup"]
          : [],
      testMatch: [
        /navigation\/platform-admin-navigation\.spec\.ts/,
        /navigation\/all-pages\.spec\.ts/,
      ],
      use: {
        ...devices["Desktop Chrome"],
        baseURL: `${baseHost}/fr`,
        ...(hasPlatformAdminAuth || process.env.PLAYWRIGHT_PLATFORM_ADMIN_EMAIL
          ? { storageState: ".auth/platform-admin.json" }
          : {}),
      },
    },
  ],
  webServer: process.env.PLAYWRIGHT_SKIP_WEBSERVER
    ? undefined
    : {
        command: "npm run dev",
        url: baseHost,
        reuseExistingServer: !process.env.CI,
        timeout: 120_000,
      },
});
