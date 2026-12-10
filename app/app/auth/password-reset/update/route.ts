import { NextRequest } from "next/server";

import { completePasswordResetUpdate } from "@/lib/auth/complete-password-reset-update";
import {
  forgotPasswordRedirect,
  localeFromFormData,
  sameOriginFailedRedirect,
} from "@/lib/auth/forgot-password-redirect";
import { PASSWORD_RESET_GRANT_COOKIE } from "@/lib/auth/password-reset-grant-core";
import { isSameOriginFormPost } from "@/lib/auth/same-origin-form-post";

export async function POST(request: NextRequest) {
  if (!isSameOriginFormPost(request)) {
    return sameOriginFailedRedirect(request);
  }

  const formData = await request.formData();
  const locale = localeFromFormData(formData);
  const result = await completePasswordResetUpdate({
    password: String(formData.get("password") ?? ""),
    passwordConfirm: String(formData.get("passwordConfirm") ?? ""),
    cookieRaw: request.cookies.get(PASSWORD_RESET_GRANT_COOKIE)?.value,
  });

  if (!result.ok) {
    return forgotPasswordRedirect(request, locale, result.path);
  }

  return forgotPasswordRedirect(
    request,
    locale,
    { notice: "success" },
    { clearGrant: true },
  );
}
