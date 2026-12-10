import { randomBytes } from "node:crypto";

/** URL-safe invite token (256 bits). */
export function generatePlatformAdminInviteToken(): string {
  return randomBytes(32).toString("base64url");
}

export const PLATFORM_ADMIN_INVITE_TTL_MS = 7 * 24 * 60 * 60 * 1000;

export function platformAdminInviteExpiresAt(from = Date.now()): string {
  return new Date(from + PLATFORM_ADMIN_INVITE_TTL_MS).toISOString();
}

export function isPlatformAdminInviteExpired(expiresAt: string, now = Date.now()): boolean {
  return new Date(expiresAt).getTime() <= now;
}
