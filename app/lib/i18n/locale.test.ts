import { beforeEach, describe, expect, it, vi } from "vitest";

import { LOCALE_COOKIE_NAME, UI_LOCALE_COOKIE_NAME } from "@/i18n/config";

const getLocale = vi.fn(async () => "en");
const cookies = vi.fn();

vi.mock("next-intl/server", () => ({
  getLocale,
}));

vi.mock("next/headers", () => ({
  cookies,
}));

describe("getAppLocale", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    cookies.mockResolvedValue({
      get: (name: string) => {
        const store: Record<string, string> = (globalThis as { __localeCookies?: Record<string, string> }).__localeCookies ?? {};
        const value = store[name];
        return value ? { name, value } : undefined;
      },
    });
    delete (globalThis as { __localeCookies?: Record<string, string> }).__localeCookies;
  });

  it("prefers OSTRATA_UI_LOCALE over NEXT_LOCALE and next-intl", async () => {
    (globalThis as { __localeCookies?: Record<string, string> }).__localeCookies = {
      [UI_LOCALE_COOKIE_NAME]: "fr",
      [LOCALE_COOKIE_NAME]: "en",
    };
    getLocale.mockResolvedValue("en");

    const { getAppLocale } = await import("@/lib/i18n/locale");
    await expect(getAppLocale()).resolves.toBe("fr");
  });

  it("falls back to NEXT_LOCALE when UI locale is unset", async () => {
    (globalThis as { __localeCookies?: Record<string, string> }).__localeCookies = {
      [LOCALE_COOKIE_NAME]: "fr",
    };
    getLocale.mockResolvedValue("en");

    const { getAppLocale } = await import("@/lib/i18n/locale");
    await expect(getAppLocale()).resolves.toBe("fr");
  });

  it("falls back to next-intl when no locale cookies are set", async () => {
    getLocale.mockResolvedValue("fr");

    const { getAppLocale } = await import("@/lib/i18n/locale");
    await expect(getAppLocale()).resolves.toBe("fr");
  });
});
