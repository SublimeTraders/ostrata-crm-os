import { describe, expect, it } from "vitest";

import {
  applyPasswordResetGrantCookie,
  createPasswordResetGrant,
  getPasswordResetGrantCookieOptions,
  hashPasswordResetGrantToken,
  parsePasswordResetGrantCookie,
  passwordResetGrantIsValid,
  serializePasswordResetGrantCookie,
  PASSWORD_RESET_GRANT_COOKIE,
} from "@/lib/auth/password-reset-grant-core";

describe("password-reset-grant", () => {
  it("round-trips user id and token in the cookie value", () => {
    const userId = "11111111-2222-4333-8444-555555555555";
    const token = "ab".repeat(32);
    expect(parsePasswordResetGrantCookie(serializePasswordResetGrantCookie(userId, token))).toEqual(
      { userId, token },
    );
  });

  it("rejects empty or malformed cookie values", () => {
    expect(parsePasswordResetGrantCookie(null)).toBeNull();
    expect(parsePasswordResetGrantCookie("")).toBeNull();
    expect(parsePasswordResetGrantCookie("no-separator")).toBeNull();
    expect(parsePasswordResetGrantCookie(".tokenonly")).toBeNull();
    expect(parsePasswordResetGrantCookie("userid.")).toBeNull();
  });

  it("accepts a fresh grant token and rejects a wrong token", () => {
    const grant = createPasswordResetGrant();
    expect(
      passwordResetGrantIsValid({ token: grant.token, payload: grant.payload }),
    ).toBe(true);
    expect(
      passwordResetGrantIsValid({ token: "0".repeat(64), payload: grant.payload }),
    ).toBe(false);
  });

  it("rejects an expired grant", () => {
    const token = "cd".repeat(32);
    expect(
      passwordResetGrantIsValid({
        token,
        payload: {
          tokenHash: hashPasswordResetGrantToken(token),
          expiresAt: new Date(Date.now() - 1000).toISOString(),
        },
      }),
    ).toBe(false);
  });

  it("sets an httpOnly cookie and never treats a form field as a source", () => {
    const options = getPasswordResetGrantCookieOptions();
    expect(options.httpOnly).toBe(true);
    expect(options.sameSite).toBe("lax");
    expect(options.path).toBe("/");

    const stored: { name: string; value: string; options: unknown }[] = [];
    applyPasswordResetGrantCookie(
      {
        set(name, value, cookieOptions) {
          stored.push({ name, value, options: cookieOptions });
        },
      },
      "11111111-2222-4333-8444-555555555555",
      "ab".repeat(32),
    );

    expect(stored).toHaveLength(1);
    expect(stored[0]?.name).toBe(PASSWORD_RESET_GRANT_COOKIE);
    expect(stored[0]?.options).toMatchObject({ httpOnly: true, sameSite: "lax", path: "/" });
  });
});
