import { createHash, randomBytes } from "node:crypto";
import type { User } from "@supabase/supabase-js";

export const PASSWORD_RESET_GRANT_TTL_MS = 20 * 60 * 1000;
export const PASSWORD_RESET_GRANT_COOKIE = "ostrata_password_reset_grant";

export type PasswordResetGrantCookieOptions = {
  httpOnly: true;
  secure: boolean;
  sameSite: "lax";
  maxAge: number;
  path: "/";
};

export function getPasswordResetGrantCookieOptions(): PasswordResetGrantCookieOptions {
  return {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    maxAge: Math.floor(PASSWORD_RESET_GRANT_TTL_MS / 1000),
    path: "/",
  };
}

type CookieSetter = {
  set: (name: string, value: string, options?: PasswordResetGrantCookieOptions) => unknown;
};

export function applyPasswordResetGrantCookie(
  cookieStore: CookieSetter,
  userId: string,
  token: string,
): void {
  cookieStore.set(
    PASSWORD_RESET_GRANT_COOKIE,
    serializePasswordResetGrantCookie(userId, token),
    getPasswordResetGrantCookieOptions(),
  );
}

export function applyClearPasswordResetGrantCookie(cookieStore: CookieSetter): void {
  cookieStore.set(PASSWORD_RESET_GRANT_COOKIE, "", {
    ...getPasswordResetGrantCookieOptions(),
    maxAge: 0,
  });
}

export type PasswordResetGrantPayload = {
  tokenHash: string;
  expiresAt: string;
};

export function hashPasswordResetGrantToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}

export function createPasswordResetGrant(): {
  token: string;
  payload: PasswordResetGrantPayload;
} {
  const token = randomBytes(32).toString("hex");
  return {
    token,
    payload: {
      tokenHash: hashPasswordResetGrantToken(token),
      expiresAt: new Date(Date.now() + PASSWORD_RESET_GRANT_TTL_MS).toISOString(),
    },
  };
}

export function serializePasswordResetGrantCookie(userId: string, token: string): string {
  return `${userId}.${token}`;
}

export function parsePasswordResetGrantCookie(
  value: string | undefined | null,
): { userId: string; token: string } | null {
  if (!value) {
    return null;
  }

  const separator = value.indexOf(".");
  if (separator <= 0) {
    return null;
  }

  const userId = value.slice(0, separator).trim();
  const token = value.slice(separator + 1).trim();
  if (!userId || !token) {
    return null;
  }

  return { userId, token };
}

export function readPasswordResetGrantFromUser(
  user: User,
): PasswordResetGrantPayload | null {
  const grant = (user.user_metadata?.password_reset_grant ?? null) as
    | { tokenHash?: string; expiresAt?: string }
    | null;

  if (!grant?.tokenHash || !grant.expiresAt) {
    return null;
  }

  return {
    tokenHash: grant.tokenHash,
    expiresAt: grant.expiresAt,
  };
}

export function passwordResetGrantIsValid(input: {
  token: string;
  payload: PasswordResetGrantPayload | null | undefined;
}): boolean {
  const payload = input.payload;
  if (!payload?.tokenHash || !payload.expiresAt) {
    return false;
  }

  const expiry = Date.parse(payload.expiresAt);
  if (!Number.isFinite(expiry) || expiry <= Date.now()) {
    return false;
  }

  return hashPasswordResetGrantToken(input.token) === payload.tokenHash;
}
