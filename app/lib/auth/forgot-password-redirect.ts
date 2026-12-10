import { NextResponse } from "next/server";

import type { AppLocale } from "@/i18n/config";
import {
  localizeForgotPasswordPath,
  localizedForgotPasswordUrl,
  parseForgotPasswordLocale,
} from "@/lib/auth/forgot-password-urls";
import {
  applyClearPasswordResetGrantCookie,
  applyPasswordResetGrantCookie,
} from "@/lib/auth/password-reset-grant-core";

export function forgotPasswordRedirect(
  request: Request,
  locale: AppLocale,
  pathOrQuery:
    | string
    | Parameters<typeof localizedForgotPasswordUrl>[1],
  cookies?: {
    grant?: { userId: string; token: string };
    clearGrant?: boolean;
  },
): NextResponse {
  const path =
    typeof pathOrQuery === "string"
      ? localizeForgotPasswordPath(pathOrQuery, locale)
      : localizedForgotPasswordUrl(locale, pathOrQuery);
  const response = NextResponse.redirect(new URL(path, request.url), 303);
  if (cookies?.grant) {
    applyPasswordResetGrantCookie(response.cookies, cookies.grant.userId, cookies.grant.token);
  }
  if (cookies?.clearGrant) {
    applyClearPasswordResetGrantCookie(response.cookies);
  }
  return response;
}

export function localeFromFormData(formData: FormData): AppLocale {
  return parseForgotPasswordLocale(formData.get("locale"));
}

export function sameOriginFailedRedirect(request: Request): NextResponse {
  return forgotPasswordRedirect(request, parseForgotPasswordLocale(undefined), {
    error: "unknown",
  });
}
