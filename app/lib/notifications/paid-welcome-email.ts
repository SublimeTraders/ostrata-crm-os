import { emailShell, escapeEmailHtml } from "@/lib/notifications/signup-flow-email";
import {
  emailAbsoluteUrl,
  normalizeNotificationLocale,
  sendSafe,
  type NotificationLocale,
} from "@/lib/notifications/email-helpers";

const OPERATIONS_PATH = "/dashboard/operations";

const COPY: Record<
  NotificationLocale,
  {
    subject: (workspaceName: string) => string;
    title: string;
    greetingGeneric: string;
    greetingNamed: (name: string) => string;
    intro: (workspaceName: string) => string;
    body: string;
    ctaLabel: string;
    footer: string;
    textContent: (greeting: string, workspaceName: string, operationsUrl: string) => string;
  }
> = {
  en: {
    subject: (workspaceName) => `Welcome to OSTRATA, ${workspaceName}`,
    title: "You're all set",
    greetingGeneric: "Hi there,",
    greetingNamed: (name) => `Hi ${escapeEmailHtml(name)},`,
    intro: (workspaceName) =>
      `Thank you for subscribing. <strong>${escapeEmailHtml(workspaceName)}</strong> is now an active OSTRATA workspace.`,
    body: "If you have a question, hit a rough edge, or need a feature, reply to this email. The OSTRATA team will help.",
    ctaLabel: "Open OSTRATA",
    footer: "— The OSTRATA team",
    textContent: (greeting, workspaceName, operationsUrl) =>
      `${greeting}\n\nThank you for subscribing. "${workspaceName}" is now an active OSTRATA workspace.\n\nIf you have a question, hit a rough edge, or need a feature, reply to this email. The OSTRATA team will help.\n\n${operationsUrl}\n\n— The OSTRATA team`,
  },
  fr: {
    subject: (workspaceName) => `Bienvenue sur OSTRATA, ${workspaceName}`,
    title: "Tout est prêt",
    greetingGeneric: "Bonjour,",
    greetingNamed: (name) => `Bonjour ${escapeEmailHtml(name)},`,
    intro: (workspaceName) =>
      `Merci pour votre abonnement. <strong>${escapeEmailHtml(workspaceName)}</strong> est maintenant un espace OSTRATA actif.`,
    body: "Si vous avez une question, un point à améliorer ou besoin d'une fonctionnalité, répondez à cet e-mail. L'équipe OSTRATA vous aidera.",
    ctaLabel: "Ouvrir OSTRATA",
    footer: "— L'équipe OSTRATA",
    textContent: (greeting, workspaceName, operationsUrl) =>
      `${greeting}\n\nMerci pour votre abonnement. « ${workspaceName} » est maintenant un espace OSTRATA actif.\n\nSi vous avez une question, un point à améliorer ou besoin d'une fonctionnalité, répondez à cet e-mail. L'équipe OSTRATA vous aidera.\n\n${operationsUrl}\n\n— L'équipe OSTRATA`,
  },
};

/**
 * Sent once, on first conversion to a paying subscription (never on renewals —
 * caller is responsible for only invoking this when the org was previously
 * never-subscribed). See lib/billing/stripe-webhook.ts.
 */
export async function sendPaidWelcomeEmail(input: {
  to: string;
  workspaceName: string;
  ownerFirstName?: string | null;
  locale?: NotificationLocale | string | null;
}): Promise<void> {
  const locale = normalizeNotificationLocale(input.locale);
  const copy = COPY[locale];
  const operationsUrl = emailAbsoluteUrl(OPERATIONS_PATH, locale);
  const greeting = input.ownerFirstName
    ? copy.greetingNamed(input.ownerFirstName)
    : copy.greetingGeneric;

  await sendSafe("paid_welcome", {
    to: [{ email: input.to }],
    subject: copy.subject(input.workspaceName),
    textContent: copy.textContent(greeting, input.workspaceName, operationsUrl),
    htmlContent: emailShell({
      greeting,
      title: copy.title,
      intro: copy.intro(input.workspaceName),
      body: copy.body,
      ctaLabel: copy.ctaLabel,
      ctaHref: operationsUrl,
      footer: copy.footer,
    }),
    tags: ["billing", "paid-welcome", locale],
  });
}
