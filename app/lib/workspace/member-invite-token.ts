import { randomBytes } from "node:crypto";

/** URL-safe invite token (256 bits). */
export function generateMemberInviteToken(): string {
  return randomBytes(32).toString("base64url");
}

export const MEMBER_INVITE_TTL_MS = 24 * 60 * 60 * 1000;

export function memberInviteExpiresAt(from = Date.now()): string {
  return new Date(from + MEMBER_INVITE_TTL_MS).toISOString();
}

export function isMemberInviteExpired(expiresAt: string, now = Date.now()): boolean {
  return new Date(expiresAt).getTime() <= now;
}
