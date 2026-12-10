import { NextResponse } from "next/server";

import { completePasswordResetCodeVerification } from "@/lib/auth/complete-password-reset-code";
import {
  forgotPasswordRedirect,
  localeFromFormData,
  sameOriginFailedRedirect,
} from "@/lib/auth/forgot-password-redirect";
import { localizedForgotPasswordUrl } from "@/lib/auth/forgot-password-urls";
import { isSameOriginFormPost } from "@/lib/auth/same-origin-form-post";

export async function GET(request: Request) {
  return NextResponse.redirect(
    new URL(localizedForgotPasswordUrl("en"), request.url),
    303,
  );
}

export async function POST(request: Request) {
  if (!isSameOriginFormPost(request)) {
    return sameOriginFailedRedirect(request);
  }

  const formData = await request.formData();
  const locale = localeFromFormData(formData);
  const result = await completePasswordResetCodeVerification({
    email: String(formData.get("email") ?? ""),
    code: String(formData.get("code") ?? ""),
  });

  if (!result.ok) {
    return forgotPasswordRedirect(request, locale, result.path);
  }

  return forgotPasswordRedirect(
    request,
    locale,
    { notice: "new_password" },
    { grant: { userId: result.userId, token: result.token } },
  );
}
