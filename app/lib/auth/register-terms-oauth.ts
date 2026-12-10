import { cookies } from "next/headers";

import { TERMS_ACCEPTANCE_VERSION } from "@/lib/legal/terms-acceptance";

export const REGISTER_TERMS_OAUTH_COOKIE = "ostrata_register_terms_accepted";

const REGISTER_TERMS_OAUTH_MAX_AGE_SEC = 15 * 60;

export async function setRegisterTermsOAuthCookie(
  version: string = TERMS_ACCEPTANCE_VERSION,
): Promise<void> {
  const cookieStore = await cookies();
  cookieStore.set(REGISTER_TERMS_OAUTH_COOKIE, version, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    maxAge: REGISTER_TERMS_OAUTH_MAX_AGE_SEC,
    path: "/",
  });
}

export async function readRegisterTermsOAuthCookie(): Promise<string | null> {
  const cookieStore = await cookies();
  return cookieStore.get(REGISTER_TERMS_OAUTH_COOKIE)?.value?.trim() || null;
}

export async function clearRegisterTermsOAuthCookie(): Promise<void> {
  const cookieStore = await cookies();
  // Match set() path so delete actually clears in all browsers / Next runtimes.
  cookieStore.set(REGISTER_TERMS_OAUTH_COOKIE, "", {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    maxAge: 0,
    path: "/",
  });
}
