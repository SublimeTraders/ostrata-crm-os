import {
  MIN_PASSWORD_LENGTH,
  PASSWORD_COMPLEXITY_RE,
  validatePasswordPair,
} from "@/lib/auth/sign-up-error";
import { forgotPasswordLogicalUrl } from "@/lib/auth/forgot-password-urls";
import { validatePasswordResetGrantCookieValue } from "@/lib/auth/password-reset-grant";
import { createServiceRoleClient } from "@/lib/supabase/service-role";

export type CompletePasswordResetUpdateResult =
  | { ok: true }
  | { ok: false; path: string };

export async function completePasswordResetUpdate(input: {
  password: string;
  passwordConfirm: string;
  cookieRaw: string | undefined | null;
}): Promise<CompletePasswordResetUpdateResult> {
  const password = input.password;
  const passwordConfirm = input.passwordConfirm;

  const validationError = validatePasswordPair(password, passwordConfirm);
  if (validationError) {
    return {
      ok: false,
      path: forgotPasswordLogicalUrl({
        notice: "new_password",
        error: validationError,
      }),
    };
  }

  if (password.length < MIN_PASSWORD_LENGTH) {
    return {
      ok: false,
      path: forgotPasswordLogicalUrl({
        notice: "new_password",
        error: "password_length",
      }),
    };
  }

  if (!PASSWORD_COMPLEXITY_RE.test(password)) {
    return {
      ok: false,
      path: forgotPasswordLogicalUrl({
        notice: "new_password",
        error: "password_complexity",
      }),
    };
  }

  const grant = await validatePasswordResetGrantCookieValue(input.cookieRaw);
  if (!grant) {
    console.error("[forgot-password] missing or invalid reset grant on password update");
    return { ok: false, path: forgotPasswordLogicalUrl({ error: "session_expired" }) };
  }

  const service = createServiceRoleClient();
  const { data: userData, error: userError } = await service.auth.admin.getUserById(
    grant.userId,
  );
  const user = userData?.user;
  if (userError || !user) {
    return { ok: false, path: forgotPasswordLogicalUrl({ error: "session_expired" }) };
  }

  const { error: updateError } = await service.auth.admin.updateUserById(grant.userId, {
    password,
    user_metadata: {
      ...(user.user_metadata ?? {}),
      password_reset_grant: null,
    },
  });
  if (updateError) {
    console.error("[forgot-password] updateUser password", updateError);
    const errorCode = updateError.code === "same_password" ? "same_password" : "unknown";
    return {
      ok: false,
      path: forgotPasswordLogicalUrl({ notice: "new_password", error: errorCode }),
    };
  }

  return { ok: true };
}
