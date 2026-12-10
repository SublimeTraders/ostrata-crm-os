import { cookies } from "next/headers";

export const MEMBER_INVITE_OAUTH_COOKIE = "ostrata_member_invite_token";

const MEMBER_INVITE_OAUTH_MAX_AGE_SEC = 15 * 60;

export async function setMemberInviteOAuthCookie(token: string): Promise<void> {
  const cookieStore = await cookies();
  cookieStore.set(MEMBER_INVITE_OAUTH_COOKIE, token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    maxAge: MEMBER_INVITE_OAUTH_MAX_AGE_SEC,
    path: "/",
  });
}

export async function readMemberInviteOAuthCookie(): Promise<string | null> {
  const cookieStore = await cookies();
  return cookieStore.get(MEMBER_INVITE_OAUTH_COOKIE)?.value?.trim() ?? null;
}

export async function clearMemberInviteOAuthCookie(): Promise<void> {
  const cookieStore = await cookies();
  cookieStore.delete(MEMBER_INVITE_OAUTH_COOKIE);
}
