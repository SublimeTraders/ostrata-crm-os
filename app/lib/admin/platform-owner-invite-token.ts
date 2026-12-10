import { randomBytes } from "node:crypto";

/** URL-safe invite token (256 bits). */
export function generatePlatformOwnerInviteToken(): string {
  return randomBytes(32).toString("base64url");
}

export const PLATFORM_OWNER_INVITE_TTL_MS = 7 * 24 * 60 * 60 * 1000;

export function platformOwnerInviteExpiresAt(from = Date.now()): string {
  return new Date(from + PLATFORM_OWNER_INVITE_TTL_MS).toISOString();
}

export function isPlatformOwnerInviteExpired(expiresAt: string, now = Date.now()): boolean {
  return new Date(expiresAt).getTime() <= now;
}
