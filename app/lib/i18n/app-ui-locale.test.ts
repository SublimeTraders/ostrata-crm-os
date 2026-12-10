import { describe, expect, it } from "vitest";

import { NextRequest } from "next/server";

import { LOCALE_COOKIE_NAME, UI_LOCALE_COOKIE_NAME } from "@/i18n/config";
import {
  parseUiLocaleFromCookieHeader,
  resolveAppUiLocaleRedirect,
  shouldSyncMarketingLocaleWithUiLocale,
  withSyncedMarketingLocaleRequest,
} from "@/lib/i18n/app-ui-locale";

describe("app UI locale", () => {
  it("parses OSTRATA_UI_LOCALE from cookie header", () => {
    expect(parseUiLocaleFromCookieHeader(`${UI_LOCALE_COOKIE_NAME}=en`)).toBe("en");
    expect(parseUiLocaleFromCookieHeader("")).toBeNull();
  });

  it("redirects French dashboard URLs to English when UI locale is en", () => {
    const request = new NextRequest(
      "https://example.com/fr/tableau-de-bord/operations",
      {
        headers: {
          cookie: `${UI_LOCALE_COOKIE_NAME}=en`,
        },
      },
    );

    const response = resolveAppUiLocaleRedirect(request);
    expect(response?.status).toBe(307);
    expect(response?.headers.get("location")).toBe(
      "https://example.com/dashboard/operations",
    );
    expect(response?.cookies.get("NEXT_LOCALE")?.value).toBe("en");
  });

  it("does not redirect marketing pages", () => {
    const request = new NextRequest("https://example.com/fr/fonctionnalites/schema", {
      headers: {
        cookie: `${UI_LOCALE_COOKIE_NAME}=en`,
      },
    });

    expect(resolveAppUiLocaleRedirect(request)).toBeNull();
  });

  it("does not redirect onboarding when UI locale mismatches URL", () => {
    const request = new NextRequest("https://example.com/onboarding/create", {
      headers: {
        cookie: `${UI_LOCALE_COOKIE_NAME}=fr`,
      },
    });

    expect(resolveAppUiLocaleRedirect(request)).toBeNull();
    expect(shouldSyncMarketingLocaleWithUiLocale(request)).toBe(false);
  });

  it("does not redirect French onboarding when UI locale is en", () => {
    const request = new NextRequest(
      "https://example.com/fr/prise-en-main/creer",
      {
        headers: {
          cookie: `${UI_LOCALE_COOKIE_NAME}=en`,
        },
      },
    );

    expect(resolveAppUiLocaleRedirect(request)).toBeNull();
  });

  it("does not redirect when URL already matches UI locale", () => {
    const request = new NextRequest("https://example.com/dashboard/operations", {
      headers: {
        cookie: `${UI_LOCALE_COOKIE_NAME}=en`,
      },
    });

    expect(resolveAppUiLocaleRedirect(request)).toBeNull();
  });

  it("syncs NEXT_LOCALE on request when UI locale is set on protected paths", () => {
    const request = new NextRequest("https://example.com/dashboard/operations", {
      headers: {
        cookie: `${UI_LOCALE_COOKIE_NAME}=en; ${LOCALE_COOKIE_NAME}=fr`,
      },
    });

    expect(resolveAppUiLocaleRedirect(request)).toBeNull();

    const synced = withSyncedMarketingLocaleRequest(request);
    expect(synced.headers.get("cookie")).toContain(`${LOCALE_COOKIE_NAME}=en`);
    expect(synced.headers.get("cookie")).not.toContain(`${LOCALE_COOKIE_NAME}=fr`);
  });

  it("does not clone server action POSTs when marketing locale would sync", async () => {
    const request = new NextRequest("https://example.com/dashboard/personal/mcp", {
      method: "POST",
      headers: {
        cookie: `${UI_LOCALE_COOKIE_NAME}=fr; ${LOCALE_COOKIE_NAME}=en`,
        "content-type": "text/plain;charset=UTF-8",
        "next-action": "abc123",
      },
      body: "server-action-payload",
    });

    const synced = withSyncedMarketingLocaleRequest(request);
    expect(synced).toBe(request);
    expect(synced.headers.get("next-action")).toBe("abc123");
    expect(await synced.text()).toBe("server-action-payload");
  });

  it("preserves POST body when syncing marketing locale cookie on non-action POSTs", async () => {
    const request = new NextRequest("https://example.com/dashboard/personal/mcp", {
      method: "POST",
      headers: {
        cookie: `${UI_LOCALE_COOKIE_NAME}=fr; ${LOCALE_COOKIE_NAME}=en`,
        "content-type": "text/plain;charset=UTF-8",
      },
      body: "form-payload",
    });

    const synced = withSyncedMarketingLocaleRequest(request);
    expect(synced).not.toBe(request);
    expect(synced.headers.get("cookie")).toContain(`${LOCALE_COOKIE_NAME}=fr`);
    expect(await synced.text()).toBe("form-payload");
  });

  it("does not redirect server actions when URL locale mismatches UI locale", () => {
    const request = new NextRequest(
      "https://example.com/fr/tableau-de-bord/personnel/mcp",
      {
        method: "POST",
        headers: {
          cookie: `${UI_LOCALE_COOKIE_NAME}=en`,
          "next-action": "abc123",
        },
      },
    );

    expect(resolveAppUiLocaleRedirect(request)).toBeNull();
  });

  it("does not sync marketing locale from UI locale on homepage", () => {
    const request = new NextRequest("https://example.com/fr", {
      headers: {
        cookie: `${UI_LOCALE_COOKIE_NAME}=en; ${LOCALE_COOKIE_NAME}=fr`,
      },
    });

    expect(shouldSyncMarketingLocaleWithUiLocale(request)).toBe(false);
    expect(withSyncedMarketingLocaleRequest(request)).toBe(request);
  });
});
