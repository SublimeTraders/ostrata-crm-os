import { cookies } from "next/headers";

export const PLATFORM_ADMIN_INVITE_OAUTH_COOKIE = "ostrata_platform_admin_invite_token";

const PLATFORM_ADMIN_INVITE_OAUTH_MAX_AGE_SEC = 15 * 60;

export async function setPlatformAdminInviteOAuthCookie(token: string): Promise<void> {
  const cookieStore = await cookies();
  cookieStore.set(PLATFORM_ADMIN_INVITE_OAUTH_COOKIE, token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    maxAge: PLATFORM_ADMIN_INVITE_OAUTH_MAX_AGE_SEC,
    path: "/",
  });
}

export async function readPlatformAdminInviteOAuthCookie(): Promise<string | null> {
  const cookieStore = await cookies();
  return cookieStore.get(PLATFORM_ADMIN_INVITE_OAUTH_COOKIE)?.value?.trim() ?? null;
}

export async function clearPlatformAdminInviteOAuthCookie(): Promise<void> {
  const cookieStore = await cookies();
  cookieStore.delete(PLATFORM_ADMIN_INVITE_OAUTH_COOKIE);
}
