import { describe, expect, it } from "vitest";

import { UI_LOCALE_COOKIE_NAME } from "@/i18n/config";
import {
  buildMarketingLocaleCookieValue,
  buildUiLocaleCookieValue,
  localeCookieOptions,
} from "@/lib/i18n/locale-cookie";

describe("locale cookie", () => {
  it("builds separate marketing and UI locale cookies", () => {
    expect(buildUiLocaleCookieValue("en")).toEqual({
      name: UI_LOCALE_COOKIE_NAME,
      value: "en",
      path: "/",
      maxAge: 60 * 60 * 24 * 365,
      sameSite: "lax",
      secure: process.env.NODE_ENV === "production",
    });
    expect(buildMarketingLocaleCookieValue("fr").name).toBe("NEXT_LOCALE");
    expect(localeCookieOptions.maxAge).toBe(60 * 60 * 24 * 365);
  });
});
