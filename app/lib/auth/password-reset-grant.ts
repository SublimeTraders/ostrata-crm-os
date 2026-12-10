import { cookies } from "next/headers";

import {
  parsePasswordResetGrantCookie,
  passwordResetGrantIsValid,
  readPasswordResetGrantFromUser,
  PASSWORD_RESET_GRANT_COOKIE,
} from "@/lib/auth/password-reset-grant-core";
import { createServiceRoleClient } from "@/lib/supabase/service-role";

export {
  applyClearPasswordResetGrantCookie,
  applyPasswordResetGrantCookie,
  createPasswordResetGrant,
  getPasswordResetGrantCookieOptions,
  hashPasswordResetGrantToken,
  parsePasswordResetGrantCookie,
  passwordResetGrantIsValid,
  readPasswordResetGrantFromUser,
  serializePasswordResetGrantCookie,
  PASSWORD_RESET_GRANT_COOKIE,
  PASSWORD_RESET_GRANT_TTL_MS,
} from "@/lib/auth/password-reset-grant-core";
export type { PasswordResetGrantPayload } from "@/lib/auth/password-reset-grant-core";

export async function validatePasswordResetGrantCookieValue(
  cookieRaw: string | undefined | null,
): Promise<{ userId: string; token: string } | null> {
  const parsed = parsePasswordResetGrantCookie(cookieRaw);
  if (!parsed) {
    return null;
  }

  const service = createServiceRoleClient();
  const { data, error } = await service.auth.admin.getUserById(parsed.userId);
  if (error || !data.user) {
    console.error("[forgot-password] grant user lookup", error);
    return null;
  }

  if (
    !passwordResetGrantIsValid({
      token: parsed.token,
      payload: readPasswordResetGrantFromUser(data.user),
    })
  ) {
    return null;
  }

  return parsed;
}

/**
 * Authorizes a reset only from the httpOnly grant cookie.
 * Client-submitted values (hidden fields, POST body) are never accepted.
 */
export async function resolveValidPasswordResetGrant(): Promise<{
  userId: string;
  token: string;
} | null> {
  return validatePasswordResetGrantCookieValue(
    (await cookies()).get(PASSWORD_RESET_GRANT_COOKIE)?.value,
  );
}
