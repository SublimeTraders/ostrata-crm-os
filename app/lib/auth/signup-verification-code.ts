import { createHash, randomInt } from "node:crypto";

export type SignupVerificationPayload = {
  codeHash: string;
  expiresAt: string;
  lastSentAt?: string;
  /** Failed verification attempts for this code. */
  attempts?: number;
};

export const SIGNUP_VERIFICATION_RESEND_COOLDOWN_SEC = 60;
/** Max wrong guesses per issued code; afterwards a new code must be requested. */
export const SIGNUP_VERIFICATION_MAX_ATTEMPTS = 5;

const CODE_DIGITS = 6;
const CODE_TTL_MINUTES = 20;

function hashCode(code: string): string {
  return createHash("sha256").update(code).digest("hex");
}

export function generateSignupVerificationCode(): {
  code: string;
  payload: SignupVerificationPayload;
} {
  const max = 10 ** CODE_DIGITS;
  const numeric = randomInt(0, max);
  const code = String(numeric).padStart(CODE_DIGITS, "0");
  const expiresAt = new Date(Date.now() + CODE_TTL_MINUTES * 60 * 1000).toISOString();
  return {
    code,
    payload: {
      codeHash: hashCode(code),
      expiresAt,
      attempts: 0,
    },
  };
}

export function verifySignupVerificationCode(input: {
  code: string;
  payload: SignupVerificationPayload | null | undefined;
}): { ok: true } | { ok: false; error: "invalid" | "expired" | "missing" | "too_many" } {
  const payload = input.payload;
  if (!payload?.codeHash || !payload.expiresAt) {
    return { ok: false, error: "missing" };
  }

  if ((payload.attempts ?? 0) >= SIGNUP_VERIFICATION_MAX_ATTEMPTS) {
    return { ok: false, error: "too_many" };
  }

  const now = Date.now();
  const expiry = Date.parse(payload.expiresAt);
  if (!Number.isFinite(expiry) || expiry <= now) {
    return { ok: false, error: "expired" };
  }

  const code = input.code.trim();
  if (!/^\d{6}$/.test(code)) {
    return { ok: false, error: "invalid" };
  }

  const codeHash = hashCode(code);
  if (codeHash !== payload.codeHash) {
    return { ok: false, error: "invalid" };
  }

  return { ok: true };
}

export function signupVerificationResendSecondsRemaining(
  lastSentAt: string | undefined | null,
): number {
  if (!lastSentAt) {
    return 0;
  }

  const sent = Date.parse(lastSentAt);
  if (!Number.isFinite(sent)) {
    return 0;
  }

  const cooldownMs = SIGNUP_VERIFICATION_RESEND_COOLDOWN_SEC * 1000;
  const elapsed = Date.now() - sent;
  if (elapsed >= cooldownMs) {
    return 0;
  }

  return Math.ceil((cooldownMs - elapsed) / 1000);
}

