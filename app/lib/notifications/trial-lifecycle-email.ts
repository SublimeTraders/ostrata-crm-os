import { emailShell, escapeEmailHtml } from "@/lib/notifications/signup-flow-email";
import {
  emailAbsoluteUrl,
  normalizeNotificationLocale,
  sendSafe,
  type NotificationLocale,
} from "@/lib/notifications/email-helpers";

const BILLING_PATH = "/dashboard/billing";

const EXPIRY_COPY: Record<
  NotificationLocale,
  {
    subject: (workspaceName: string) => string;
    title: string;
    greetingGeneric: string;
    greetingNamed: (name: string) => string;
    intro: (workspaceName: string, dateLabel: string) => string;
    body: string;
    ctaLabel: string;
    footer: string;
    textContent: (
      greeting: string,
      workspaceName: string,
      dateLabel: string,
      billingUrl: string,
    ) => string;
  }
> = {
  en: {
    subject: (workspaceName) =>
      `Your OSTRATA trial for ${workspaceName} ends in 3 days`,
    title: "Trial ending soon",
    greetingGeneric: "Hi there,",
    greetingNamed: (name) => `Hi ${escapeEmailHtml(name)},`,
    intro: (workspaceName, dateLabel) =>
      `Your free trial for <strong>${escapeEmailHtml(workspaceName)}</strong> ends on <strong>${escapeEmailHtml(dateLabel)}</strong>.`,
    body: "On that date the workspace will be suspended until you subscribe. Subscribe in Billing to keep full access — no charge until you choose a plan.",
    ctaLabel: "Open Billing",
    footer: "— The OSTRATA team",
    textContent: (greeting, workspaceName, dateLabel, billingUrl) =>
      `${greeting}\n\nYour free trial for "${workspaceName}" ends on ${dateLabel}.\n\nOn that date the workspace will be suspended until you subscribe. Open Billing to keep access:\n${billingUrl}\n\n— The OSTRATA team`,
  },
  fr: {
    subject: (workspaceName) =>
      `Votre essai OSTRATA pour ${workspaceName} se termine dans 3 jours`,
    title: "Fin d'essai proche",
    greetingGeneric: "Bonjour,",
    greetingNamed: (name) => `Bonjour ${escapeEmailHtml(name)},`,
    intro: (workspaceName, dateLabel) =>
      `Votre essai gratuit pour <strong>${escapeEmailHtml(workspaceName)}</strong> se termine le <strong>${escapeEmailHtml(dateLabel)}</strong>.`,
    body: "À cette date, l'espace sera suspendu jusqu'à ce que vous souscriviez. Souscrivez dans Facturation pour conserver l'accès complet.",
    ctaLabel: "Ouvrir Facturation",
    footer: "— L'équipe OSTRATA",
    textContent: (greeting, workspaceName, dateLabel, billingUrl) =>
      `${greeting}\n\nVotre essai gratuit pour « ${workspaceName} » se termine le ${dateLabel}.\n\nÀ cette date, l'espace sera suspendu jusqu'à souscription. Ouvrez Facturation pour conserver l'accès :\n${billingUrl}\n\n— L'équipe OSTRATA`,
  },
};

const DELETION_COPY: Record<
  NotificationLocale,
  {
    subject: (workspaceName: string) => string;
    title: string;
    greetingGeneric: string;
    greetingNamed: (name: string) => string;
    intro: (workspaceName: string, dateLabel: string) => string;
    body: string;
    ctaLabel: string;
    footer: string;
    textContent: (
      greeting: string,
      workspaceName: string,
      dateLabel: string,
      billingUrl: string,
    ) => string;
  }
> = {
  en: {
    subject: (workspaceName) =>
      `Your OSTRATA trial workspace ${workspaceName} will be deleted in 3 days`,
    title: "Workspace deletion soon",
    greetingGeneric: "Hi there,",
    greetingNamed: (name) => `Hi ${escapeEmailHtml(name)},`,
    intro: (workspaceName, dateLabel) =>
      `Your suspended trial workspace <strong>${escapeEmailHtml(workspaceName)}</strong> is scheduled for permanent deletion on <strong>${escapeEmailHtml(dateLabel)}</strong>.`,
    body: "Subscribe before that date to restore the workspace. After deletion, workspace data cannot be recovered.",
    ctaLabel: "Subscribe now",
    footer: "— The OSTRATA team",
    textContent: (greeting, workspaceName, dateLabel, billingUrl) =>
      `${greeting}\n\nYour suspended trial workspace "${workspaceName}" will be permanently deleted on ${dateLabel}.\n\nSubscribe before that date to restore access:\n${billingUrl}\n\n— The OSTRATA team`,
  },
  fr: {
    subject: (workspaceName) =>
      `Votre espace d'essai OSTRATA ${workspaceName} sera supprimé dans 3 jours`,
    title: "Suppression prochaine",
    greetingGeneric: "Bonjour,",
    greetingNamed: (name) => `Bonjour ${escapeEmailHtml(name)},`,
    intro: (workspaceName, dateLabel) =>
      `Votre espace d'essai suspendu <strong>${escapeEmailHtml(workspaceName)}</strong> sera définitivement supprimé le <strong>${escapeEmailHtml(dateLabel)}</strong>.`,
    body: "Souscrivez avant cette date pour restaurer l'espace. Après suppression, les données ne pourront pas être récupérées.",
    ctaLabel: "Souscrire maintenant",
    footer: "— L'équipe OSTRATA",
    textContent: (greeting, workspaceName, dateLabel, billingUrl) =>
      `${greeting}\n\nVotre espace d'essai suspendu « ${workspaceName} » sera définitivement supprimé le ${dateLabel}.\n\nSouscrivez avant cette date pour restaurer l'accès :\n${billingUrl}\n\n— L'équipe OSTRATA`,
  },
};

function formatDateLabel(iso: string, locale: NotificationLocale): string {
  const d = new Date(iso);
  return new Intl.DateTimeFormat(locale === "fr" ? "fr-FR" : "en-GB", {
    day: "numeric",
    month: "long",
    year: "numeric",
  }).format(d);
}

export async function sendTrialExpiryReminderEmail(input: {
  to: string;
  workspaceName: string;
  trialEndIso: string;
  ownerFirstName?: string | null;
  locale?: NotificationLocale | string | null;
}): Promise<void> {
  const locale = normalizeNotificationLocale(input.locale);
  const copy = EXPIRY_COPY[locale];
  const billingUrl = emailAbsoluteUrl(BILLING_PATH, locale);
  const dateLabel = formatDateLabel(input.trialEndIso, locale);
  const greeting = input.ownerFirstName
    ? copy.greetingNamed(input.ownerFirstName)
    : copy.greetingGeneric;

  await sendSafe("trial_expiry_reminder", {
    to: [{ email: input.to }],
    subject: copy.subject(input.workspaceName),
    textContent: copy.textContent(
      greeting.replace(/<[^>]+>/g, ""),
      input.workspaceName,
      dateLabel,
      billingUrl,
    ),
    htmlContent: emailShell({
      greeting,
      title: copy.title,
      intro: copy.intro(input.workspaceName, dateLabel),
      body: copy.body,
      ctaLabel: copy.ctaLabel,
      ctaHref: billingUrl,
      footer: copy.footer,
    }),
    tags: ["billing", "trial-expiry", locale],
  });
}

export async function sendTrialDeletionReminderEmail(input: {
  to: string;
  workspaceName: string;
  deletionIso: string;
  ownerFirstName?: string | null;
  locale?: NotificationLocale | string | null;
}): Promise<void> {
  const locale = normalizeNotificationLocale(input.locale);
  const copy = DELETION_COPY[locale];
  const billingUrl = emailAbsoluteUrl(BILLING_PATH, locale);
  const dateLabel = formatDateLabel(input.deletionIso, locale);
  const greeting = input.ownerFirstName
    ? copy.greetingNamed(input.ownerFirstName)
    : copy.greetingGeneric;

  await sendSafe("trial_deletion_reminder", {
    to: [{ email: input.to }],
    subject: copy.subject(input.workspaceName),
    textContent: copy.textContent(
      greeting.replace(/<[^>]+>/g, ""),
      input.workspaceName,
      dateLabel,
      billingUrl,
    ),
    htmlContent: emailShell({
      greeting,
      title: copy.title,
      intro: copy.intro(input.workspaceName, dateLabel),
      body: copy.body,
      ctaLabel: copy.ctaLabel,
      ctaHref: billingUrl,
      footer: copy.footer,
    }),
    tags: ["billing", "trial-deletion", locale],
  });
}
