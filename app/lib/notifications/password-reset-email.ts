import { sendBrevoTransactionalEmail } from "@/lib/notifications/brevo";
import {
  emailAbsoluteUrl,
  normalizeNotificationLocale,
  type NotificationLocale,
} from "@/lib/notifications/email-helpers";
import { emailShell, escapeEmailHtml } from "@/lib/notifications/signup-flow-email";

const RESET_CODE_PATH = "/forgot-password?notice=verify_code";

const COPY: Record<
  NotificationLocale,
  {
    subject: string;
    title: string;
    greetingGeneric: string;
    greetingNamed: (name: string) => string;
    intro: string;
    footer: string;
    ctaLabel: string;
    textContent: (greeting: string, code: string) => string;
  }
> = {
  en: {
    subject: "Reset your OSTRATA password",
    title: "Reset your password",
    greetingGeneric: "Hi there,",
    greetingNamed: (name) => `Hi ${escapeEmailHtml(name)},`,
    intro: "Use the 6-digit code below to reset your password.",
    footer:
      "Codes expire in 20 minutes. If you did not request a password reset, you can ignore this email.",
    ctaLabel: "Open password reset",
    textContent: (greeting, code) =>
      `${greeting} Your password reset code is ${code}. Enter this 6-digit code on the password reset page to continue.`,
  },
  fr: {
    subject: "Réinitialisez votre mot de passe OSTRATA",
    title: "Réinitialiser votre mot de passe",
    greetingGeneric: "Bonjour,",
    greetingNamed: (name) => `Bonjour ${escapeEmailHtml(name)},`,
    intro: "Utilisez le code à 6 chiffres ci-dessous pour réinitialiser votre mot de passe.",
    footer:
      "Les codes expirent dans 20 minutes. Si vous n'avez pas demandé de réinitialisation, vous pouvez ignorer cet e-mail.",
    ctaLabel: "Ouvrir la réinitialisation",
    textContent: (greeting, code) =>
      `${greeting} Votre code de réinitialisation est ${code}. Saisissez ce code à 6 chiffres sur la page de réinitialisation pour continuer.`,
  },
};

export async function sendPasswordResetCodeEmail(input: {
  email: string;
  firstName?: string;
  code: string;
  locale?: NotificationLocale | string | null;
}): Promise<{ ok: true } | { ok: false; error: string }> {
  const locale = normalizeNotificationLocale(input.locale);
  const copy = COPY[locale];
  const verifyUrl = emailAbsoluteUrl(
    `${RESET_CODE_PATH}&email=${encodeURIComponent(input.email)}`,
    locale,
  );
  const greeting = input.firstName?.trim()
    ? copy.greetingNamed(input.firstName.trim())
    : copy.greetingGeneric;
  const textGreeting = input.firstName?.trim()
    ? locale === "fr"
      ? `Bonjour ${input.firstName.trim()},`
      : `Hi ${input.firstName.trim()},`
    : locale === "fr"
      ? "Bonjour,"
      : "Hi there,";

  const result = await sendBrevoTransactionalEmail({
    to: [{ email: input.email }],
    subject: copy.subject,
    textContent: copy.textContent(textGreeting, input.code),
    htmlContent: emailShell({
      title: copy.title,
      greeting,
      intro: copy.intro,
      body: `<span style="display:inline-block;padding:8px 12px;border-radius:8px;background:#0b1220;border:1px solid #243042;color:#f9fafb;font-weight:700;letter-spacing:0.08em;font-size:18px;">${input.code}</span>`,
      footer: copy.footer,
      ctaLabel: copy.ctaLabel,
      ctaHref: verifyUrl,
    }),
    tags: ["password-reset", "verify-code", locale],
  });

  if (!result.ok) {
    console.error("[notifications] password_reset_code", result.error);
    if (result.error === "missing_brevo_config") {
      console.error(
        "[notifications] Brevo is not configured. Set BREVO_API_KEY and BREVO_SENDER_EMAIL on the Vercel project (not only team shared vars).",
      );
    }
  }

  return result;
}
