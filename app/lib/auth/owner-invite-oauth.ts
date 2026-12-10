import { cookies } from "next/headers";

export const OWNER_INVITE_OAUTH_COOKIE = "ostrata_owner_invite_token";

const OWNER_INVITE_OAUTH_MAX_AGE_SEC = 15 * 60;

export async function setOwnerInviteOAuthCookie(token: string): Promise<void> {
  const cookieStore = await cookies();
  cookieStore.set(OWNER_INVITE_OAUTH_COOKIE, token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    maxAge: OWNER_INVITE_OAUTH_MAX_AGE_SEC,
    path: "/",
  });
}

export async function readOwnerInviteOAuthCookie(): Promise<string | null> {
  const cookieStore = await cookies();
  return cookieStore.get(OWNER_INVITE_OAUTH_COOKIE)?.value?.trim() ?? null;
}

export async function clearOwnerInviteOAuthCookie(): Promise<void> {
  const cookieStore = await cookies();
  cookieStore.delete(OWNER_INVITE_OAUTH_COOKIE);
}

/** @deprecated Prefer read + clear on success so failed OAuth can be retried. */
export async function consumeOwnerInviteOAuthCookie(): Promise<string | null> {
  const token = await readOwnerInviteOAuthCookie();
  if (token) {
    await clearOwnerInviteOAuthCookie();
  }
  return token;
}
