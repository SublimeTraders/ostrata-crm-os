import type { AuthError } from "@supabase/supabase-js";

export const MIN_PASSWORD_LENGTH = 8;

/** At least one digit and one non-alphanumeric symbol. */
export const PASSWORD_COMPLEXITY_RE = /^(?=.*\d)(?=.*[^A-Za-z0-9]).+$/;

export type PasswordPairValidationError =
  | "password_mismatch"
  | "password_length"
  | "password_complexity";

export function validatePasswordPair(
  password: string,
  passwordConfirm: string,
): PasswordPairValidationError | null {
  if (password !== passwordConfirm) {
    return "password_mismatch";
  }
  if (password.length < MIN_PASSWORD_LENGTH) {
    return "password_length";
  }
  if (!PASSWORD_COMPLEXITY_RE.test(password)) {
    return "password_complexity";
  }
  return null;
}

export type PasswordStrengthScore = 0 | 1 | 2 | 3 | 4;

export type PasswordStrength = {
  score: PasswordStrengthScore;
  label: string;
};

export function getPasswordStrength(password: string): PasswordStrength {
  if (!password) {
    return { score: 0, label: "" };
  }

  const hasMinLength = password.length >= MIN_PASSWORD_LENGTH;
  const hasDigit = /\d/.test(password);
  const hasSymbol = /[^A-Za-z0-9]/.test(password);
  const meetsPolicy = hasMinLength && hasDigit && hasSymbol;

  if (meetsPolicy && password.length >= 12) {
    return { score: 4, label: "Strong" };
  }
  if (meetsPolicy) {
    return { score: 3, label: "Good" };
  }
  if (hasMinLength || (hasDigit && hasSymbol) || password.length >= 6) {
    return { score: 2, label: "Fair" };
  }
  return { score: 1, label: "Weak" };
}

export type SignUpErrorCode =
  | "missing"
  | "password_length"
  | "exists"
  | "rate_limit"
  | "email_send"
  | "redirect"
  | "signup_disabled"
  | "weak_password"
  | "signup"
  | "unknown";

export function signUpErrorCodeFromAuthError(error: AuthError): SignUpErrorCode {
  const code = error.code ?? "";
  const message = error.message.toLowerCase();

  if (code === "user_already_exists" || message.includes("already")) {
    return "exists";
  }
  if (code === "over_email_send_rate_limit" || message.includes("rate limit")) {
    return "rate_limit";
  }
  if (message.includes("sending") && message.includes("email")) {
    return "email_send";
  }
  if (code === "signup_disabled" || message.includes("signups not allowed")) {
    return "signup_disabled";
  }
  if (code === "weak_password" || message.includes("password")) {
    return "weak_password";
  }
  if (message.includes("redirect") || code === "unexpected_failure") {
    return "redirect";
  }

  return "signup";
}
