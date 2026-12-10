import {
  emailAbsoluteUrl,
  normalizeNotificationLocale,
  sendSafe,
  type NotificationLocale,
} from "@/lib/notifications/email-helpers";
import { formatPlatformFeedbackIssueCode } from "@/lib/platform-feedback/issue-code";
import {
  type PlatformFeedbackPriority,
  type PlatformFeedbackType,
} from "@/lib/platform-feedback/types";
import { escapeEmailHtml, emailShell } from "@/lib/notifications/signup-flow-email";

const TYPE_LABELS: Record<NotificationLocale, Record<PlatformFeedbackType, string>> = {
  en: {
    bug_report: "Bug report",
    feature_request: "Feature request",
    other: "Other",
  },
  fr: {
    bug_report: "Rapport de bug",
    feature_request: "Demande de fonctionnalité",
    other: "Autre",
  },
};

const PRIORITY_LABELS: Record<NotificationLocale, Record<PlatformFeedbackPriority, string>> = {
  en: {
    minor: "Minor",
    medium: "Medium",
    major: "Major",
    blocker: "Blocker",
  },
  fr: {
    minor: "Mineur",
    medium: "Moyen",
    major: "Majeur",
    blocker: "Bloquant",
  },
};

const COPY: Record<
  NotificationLocale,
  {
    greetingGeneric: string;
    greetingNamed: (name: string) => string;
    subject: string;
    title: string;
    intro: string;
    body: (typeLabel: string, organizationName: string) => string;
    ctaLabel: string;
    footerPrefix: string;
    thankYou: string;
    continueUsing: string;
    labelType: string;
    labelPriority: string;
    labelSubject: string;
    labelReference: string;
    labelWorkspace: string;
  }
> = {
  en: {
    greetingGeneric: "Hi there,",
    greetingNamed: (name) => `Hi ${escapeEmailHtml(name)},`,
    subject: "Thank you for your feedback",
    title: "Thank you for your feedback",
    intro: "We received your submission and our platform team will review it.",
    body: (typeLabel, organizationName) =>
      `Your <strong>${escapeEmailHtml(typeLabel)}</strong> for workspace <strong>${escapeEmailHtml(organizationName)}</strong> is in our queue.`,
    ctaLabel: "Open Operations",
    footerPrefix: "Reference:",
    thankYou:
      "Thank you for submitting your feedback to OSTRATA. Our team has received it and will review it soon.",
    continueUsing: "You can continue using Operations while we work on your request.",
    labelType: "Type:",
    labelPriority: "Priority:",
    labelSubject: "Subject:",
    labelReference: "Reference:",
    labelWorkspace: "Workspace:",
  },
  fr: {
    greetingGeneric: "Bonjour,",
    greetingNamed: (name) => `Bonjour ${escapeEmailHtml(name)},`,
    subject: "Merci pour votre retour",
    title: "Merci pour votre retour",
    intro: "Nous avons reçu votre soumission et notre équipe plateforme va l'examiner.",
    body: (typeLabel, organizationName) =>
      `Votre <strong>${escapeEmailHtml(typeLabel)}</strong> pour l'espace <strong>${escapeEmailHtml(organizationName)}</strong> est dans notre file d'attente.`,
    ctaLabel: "Ouvrir Opérations",
    footerPrefix: "Référence :",
    thankYou:
      "Merci d'avoir envoyé votre retour à OSTRATA. Notre équipe l'a reçu et l'examinera prochainement.",
    continueUsing:
      "Vous pouvez continuer à utiliser Opérations pendant que nous traitons votre demande.",
    labelType: "Type :",
    labelPriority: "Priorité :",
    labelSubject: "Sujet :",
    labelReference: "Référence :",
    labelWorkspace: "Espace de travail :",
  },
};

export async function sendPlatformFeedbackSubmittedEmail(input: {
  email: string;
  firstName?: string | null;
  lastName?: string | null;
  subject: string;
  type: PlatformFeedbackType;
  priority?: PlatformFeedbackPriority | null;
  organizationName: string;
  ticketId: string;
  issueCode: string;
  locale?: NotificationLocale | string | null;
}): Promise<void> {
  const locale = normalizeNotificationLocale(input.locale);
  const copy = COPY[locale];
  const recipientName = [input.firstName?.trim(), input.lastName?.trim()].filter(Boolean).join(" ");
  const greeting = recipientName ? copy.greetingNamed(recipientName) : copy.greetingGeneric;
  const typeLabel = TYPE_LABELS[locale][input.type];
  const priorityLabel =
    input.type === "bug_report" && input.priority
      ? PRIORITY_LABELS[locale][input.priority]
      : null;

  const summaryLines = [
    `${copy.labelType} ${typeLabel}`,
    priorityLabel ? `${copy.labelPriority} ${priorityLabel}` : null,
    `${copy.labelSubject} ${input.subject}`,
    `${copy.labelReference} ${formatPlatformFeedbackIssueCode(input.issueCode)}`,
    `${copy.labelWorkspace} ${input.organizationName}`,
  ].filter((line): line is string => Boolean(line));

  const textGreeting = recipientName
    ? locale === "fr"
      ? `Bonjour ${recipientName},`
      : `Hi ${recipientName},`
    : locale === "fr"
      ? "Bonjour,"
      : "Hi there,";

  await sendSafe("platform_feedback_submitted", {
    to: [{ email: input.email }],
    subject: copy.subject,
    textContent: [
      textGreeting,
      "",
      copy.thankYou,
      "",
      ...summaryLines,
      "",
      copy.continueUsing,
    ].join("\n"),
    htmlContent: emailShell({
      title: copy.title,
      greeting,
      intro: copy.intro,
      body: copy.body(typeLabel, input.organizationName),
      bullets: summaryLines.map((line) => escapeEmailHtml(line)),
      ctaLabel: copy.ctaLabel,
      ctaHref: emailAbsoluteUrl("/dashboard/operations", locale),
      footer: `${copy.footerPrefix} ${escapeEmailHtml(formatPlatformFeedbackIssueCode(input.issueCode))}`,
    }),
    tags: ["platform", "feedback", input.type, locale],
  });
}
