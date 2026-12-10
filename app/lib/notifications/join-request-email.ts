import {
  emailAbsoluteUrl,
  normalizeNotificationLocale,
  sendSafe,
  type NotificationLocale,
} from "@/lib/notifications/email-helpers";
import { emailShell, escapeEmailHtml } from "@/lib/notifications/signup-flow-email";

const ONBOARDING_PATH = "/onboarding";
const APPROVALS_PATH = "/dashboard/approvals";
const OPERATIONS_PATH = "/dashboard/operations";

const COPY: Record<
  NotificationLocale,
  {
    admin: {
      subject: (workspaceName: string) => string;
      title: string;
      intro: (who: string, workspaceName: string) => string;
      messagePrefix: string;
      noMessage: string;
      ctaLabel: string;
      textReview: (approvalsUrl: string) => string;
    };
    approved: {
      subject: (workspaceName: string) => string;
      title: string;
      intro: (workspaceName: string) => string;
      body: string;
      ctaLabel: string;
      textContent: (workspaceName: string, operationsUrl: string) => string;
    };
    rejected: {
      subject: (workspaceName: string) => string;
      title: string;
      intro: (workspaceName: string) => string;
      body: string;
      ctaLabel: string;
      textContent: (workspaceName: string, onboardingUrl: string) => string;
    };
  }
> = {
  en: {
    admin: {
      subject: (workspaceName) => `Join request for ${workspaceName}`,
      title: "New workspace join request",
      intro: (who, workspaceName) =>
        `${escapeEmailHtml(who)} requested to join <strong>${escapeEmailHtml(workspaceName)}</strong>.`,
      messagePrefix: "Message:",
      noMessage: "No message was included.",
      ctaLabel: "Review in Approvals",
      textReview: (approvalsUrl) =>
        `Review the request in Setup → Approvals: ${approvalsUrl}`,
    },
    approved: {
      subject: (workspaceName) => `You joined ${workspaceName}`,
      title: "Request approved",
      intro: (workspaceName) =>
        `You are now a member of <strong>${escapeEmailHtml(workspaceName)}</strong>.`,
      body: "Sign in to start using Operations.",
      ctaLabel: "Open Operations",
      textContent: (workspaceName, operationsUrl) =>
        `Your request to join "${workspaceName}" was approved. Sign in to open Operations: ${operationsUrl}`,
    },
    rejected: {
      subject: (workspaceName) => `Update on your request to join ${workspaceName}`,
      title: "Request not approved",
      intro: (workspaceName) =>
        `Your request to join <strong>${escapeEmailHtml(workspaceName)}</strong> was not approved.`,
      body: "You can create a workspace or submit another join request tomorrow.",
      ctaLabel: "Workspace setup",
      textContent: (workspaceName, onboardingUrl) =>
        `Your request to join "${workspaceName}" was not approved. You can submit another request tomorrow from workspace setup: ${onboardingUrl}`,
    },
  },
  fr: {
    admin: {
      subject: (workspaceName) => `Demande d'adhésion pour ${workspaceName}`,
      title: "Nouvelle demande d'adhésion à l'espace de travail",
      intro: (who, workspaceName) =>
        `${escapeEmailHtml(who)} a demandé à rejoindre <strong>${escapeEmailHtml(workspaceName)}</strong>.`,
      messagePrefix: "Message :",
      noMessage: "Aucun message n'a été inclus.",
      ctaLabel: "Examiner dans Approbations",
      textReview: (approvalsUrl) =>
        `Examinez la demande dans Configuration → Approbations : ${approvalsUrl}`,
    },
    approved: {
      subject: (workspaceName) => `Vous avez rejoint ${workspaceName}`,
      title: "Demande approuvée",
      intro: (workspaceName) =>
        `Vous êtes maintenant membre de <strong>${escapeEmailHtml(workspaceName)}</strong>.`,
      body: "Connectez-vous pour commencer à utiliser Opérations.",
      ctaLabel: "Ouvrir Opérations",
      textContent: (workspaceName, operationsUrl) =>
        `Votre demande pour rejoindre « ${workspaceName} » a été approuvée. Connectez-vous pour ouvrir Opérations : ${operationsUrl}`,
    },
    rejected: {
      subject: (workspaceName) =>
        `Mise à jour de votre demande pour rejoindre ${workspaceName}`,
      title: "Demande non approuvée",
      intro: (workspaceName) =>
        `Votre demande pour rejoindre <strong>${escapeEmailHtml(workspaceName)}</strong> n'a pas été approuvée.`,
      body: "Vous pouvez créer un espace de travail ou soumettre une autre demande demain.",
      ctaLabel: "Configuration de l'espace",
      textContent: (workspaceName, onboardingUrl) =>
        `Votre demande pour rejoindre « ${workspaceName} » n'a pas été approuvée. Vous pouvez soumettre une autre demande demain depuis la configuration de l'espace : ${onboardingUrl}`,
    },
  },
};

export async function sendJoinRequestAdminNotificationEmail(input: {
  adminEmails: string[];
  requesterName: string;
  requesterEmail: string | null;
  workspaceName: string;
  message: string | null;
  locale?: NotificationLocale | string | null;
}): Promise<void> {
  if (input.adminEmails.length === 0) {
    return;
  }

  const locale = normalizeNotificationLocale(input.locale);
  const copy = COPY[locale].admin;
  const approvalsUrl = emailAbsoluteUrl(APPROVALS_PATH, locale);
  const who = input.requesterEmail
    ? `${input.requesterName} (${input.requesterEmail})`
    : input.requesterName;
  const messageLine = input.message?.trim()
    ? `${copy.messagePrefix} "${input.message.trim()}"`
    : copy.noMessage;

  const textWho =
    locale === "fr"
      ? input.requesterEmail
        ? `${input.requesterName} (${input.requesterEmail})`
        : input.requesterName
      : who;
  const textRequestLine =
    locale === "fr"
      ? `${textWho} a demandé à rejoindre l'espace de travail « ${input.workspaceName} ».`
      : `${who} requested to join workspace "${input.workspaceName}".`;

  await sendSafe("join_request_admin", {
    to: input.adminEmails.map((email) => ({ email })),
    subject: copy.subject(input.workspaceName),
    textContent: `${textRequestLine}\n\n${messageLine}\n\n${copy.textReview(approvalsUrl)}`,
    htmlContent: emailShell({
      title: copy.title,
      intro: copy.intro(who, input.workspaceName),
      body: escapeEmailHtml(messageLine),
      ctaLabel: copy.ctaLabel,
      ctaHref: approvalsUrl,
    }),
    tags: ["workspace", "join-request", "admin", locale],
  });
}

export async function sendJoinRequestApprovedEmail(input: {
  email: string;
  workspaceName: string;
  locale?: NotificationLocale | string | null;
}): Promise<void> {
  const locale = normalizeNotificationLocale(input.locale);
  const copy = COPY[locale].approved;
  const operationsUrl = emailAbsoluteUrl(OPERATIONS_PATH, locale);

  await sendSafe("join_request_approved", {
    to: [{ email: input.email }],
    subject: copy.subject(input.workspaceName),
    textContent: copy.textContent(input.workspaceName, operationsUrl),
    htmlContent: emailShell({
      title: copy.title,
      intro: copy.intro(input.workspaceName),
      body: copy.body,
      ctaLabel: copy.ctaLabel,
      ctaHref: operationsUrl,
    }),
    tags: ["workspace", "join-request", "approved", locale],
  });
}

export async function sendJoinRequestRejectedEmail(input: {
  email: string;
  workspaceName: string;
  locale?: NotificationLocale | string | null;
}): Promise<void> {
  const locale = normalizeNotificationLocale(input.locale);
  const copy = COPY[locale].rejected;
  const onboardingUrl = emailAbsoluteUrl(ONBOARDING_PATH, locale);

  await sendSafe("join_request_rejected", {
    to: [{ email: input.email }],
    subject: copy.subject(input.workspaceName),
    textContent: copy.textContent(input.workspaceName, onboardingUrl),
    htmlContent: emailShell({
      title: copy.title,
      intro: copy.intro(input.workspaceName),
      body: copy.body,
      ctaLabel: copy.ctaLabel,
      ctaHref: onboardingUrl,
    }),
    tags: ["workspace", "join-request", "rejected", locale],
  });
}
