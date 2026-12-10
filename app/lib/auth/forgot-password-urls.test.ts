import { describe, expect, it } from "vitest";

import {
  forgotPasswordLogicalUrl,
  localizeForgotPasswordPath,
  localizedForgotPasswordUrl,
  parseForgotPasswordLocale,
  verifyPageUrl,
} from "@/lib/auth/forgot-password-urls";

describe("forgot-password-urls", () => {
  it("keeps English paths unprefixed", () => {
    expect(localizedForgotPasswordUrl("en", { notice: "new_password" })).toBe(
      "/forgot-password?notice=new_password",
    );
    expect(verifyPageUrl("user@example.com", { sent: true })).toBe(
      `/forgot-password?${new URLSearchParams({
        notice: "verify_code",
        email: "user@example.com",
        sent: "1",
      }).toString()}`,
    );
  });

  it("uses the French slug so redirects skip the locale hop", () => {
    expect(localizedForgotPasswordUrl("fr", { notice: "new_password" })).toBe(
      "/fr/mot-de-passe-oublie?notice=new_password",
    );
    expect(
      localizeForgotPasswordPath(
        forgotPasswordLogicalUrl({ notice: "success" }),
        "fr",
      ),
    ).toBe("/fr/mot-de-passe-oublie?notice=success");
  });

  it("falls back to the default locale for unknown values", () => {
    expect(parseForgotPasswordLocale("fr")).toBe("fr");
    expect(parseForgotPasswordLocale("nope")).toBe("en");
    expect(parseForgotPasswordLocale(null)).toBe("en");
  });
});
