import { sendSafe } from "@/lib/notifications/email-helpers";
import { emailShell, escapeEmailHtml } from "@/lib/notifications/signup-flow-email";
import { PLATFORM_ADMIN_INVITE_TTL_MS } from "@/lib/admin/platform-admin-invite-token";
import {
  summarizePlatformAdminPermissions,
  type PlatformAdminPermissions,
} from "@/lib/admin/platform-admin-permissions";

export type PlatformAdminInviteLocale = "en" | "fr";

const INVITE_TTL_DAYS = Math.round(PLATFORM_ADMIN_INVITE_TTL_MS / (24 * 60 * 60 * 1000));

export function normalizePlatformAdminInviteLocale(
  value: string | null | undefined,
): PlatformAdminInviteLocale {
  return value === "fr" ? "fr" : "en";
}

function formatInviteExpiry(iso: string, locale: PlatformAdminInviteLocale): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) {
    return locale === "fr"
      ? `${INVITE_TTL_DAYS} jours après l'envoi de l'invitation`
      : `${INVITE_TTL_DAYS} days from when the invite was sent`;
  }

  return date.toLocaleString(locale === "fr" ? "fr-FR" : "en-GB", {
    day: "2-digit",
    month: "2-digit",
    year: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
  });
}

const COPY: Record<
  PlatformAdminInviteLocale,
  {
    greetingNamed: (name: string) => string;
    greetingGeneric: string;
    subject: string;
    title: string;
    intro: string;
    body: string;
    bullets: string[];
    ctaLabel: string;
    textInviteLine: string;
    textHowToStart: string;
    textSteps: string[];
    textAccessLine: (access: string) => string;
    textExpiry: (expiryLabel: string) => string;
    footer: (expiryLabel: string) => string;
  }
> = {
  en: {
    greetingNamed: (name) => `Hi ${escapeEmailHtml(name)},`,
    greetingGeneric: "Hi there,",
    subject: "You're invited as a platform admin on OSTRATA",
    title: "Platform admin invite",
    intro: "You've been invited to join the <strong>OSTRATA platform admin</strong> team.",
    body: "Use your personal link below to create your account or sign in and accept access.",
    bullets: [
      "Open the link and complete your profile with a secure password or Google.",
      "If you already have an OSTRATA account, sign in with the invited email when prompted.",
      "After setup, open <strong>Platform</strong> from the main navigation.",
    ],
    ctaLabel: "Accept platform admin invite",
    textInviteLine: "You've been invited to become a platform admin on OSTRATA.",
    textHowToStart: "How to get started:",
    textSteps: [
      "1. Open your personal link below.",
      "2. Create your account with a password or Google (or sign in if you already have one).",
      "3. Open Platform from the main navigation.",
    ],
    textAccessLine: (access) => `Access granted: ${access}`,
    textExpiry: (expiryLabel) =>
      `This link expires on ${expiryLabel} (${INVITE_TTL_DAYS} days after the invite is sent).`,
    footer: (expiryLabel) =>
      `This link expires on ${expiryLabel}. If you were not expecting this invite, you can ignore this email.`,
  },
  fr: {
    greetingNamed: (name) => `Bonjour ${escapeEmailHtml(name)},`,
    greetingGeneric: "Bonjour,",
    subject: "Invitation administrateur plateforme OSTRATA",
    title: "Invitation administrateur plateforme",
    intro: "Vous êtes invité à rejoindre l'équipe <strong>administrateur plateforme OSTRATA</strong>.",
    body: "Utilisez votre lien personnel ci-dessous pour créer votre compte ou vous connecter et accepter l'accès.",
    bullets: [
      "Ouvrez le lien et complétez votre profil avec un mot de passe sécurisé ou Google.",
      "Si vous avez déjà un compte OSTRATA, connectez-vous avec l'e-mail invité.",
      "Après la configuration, ouvrez <strong>Plateforme</strong> depuis la navigation principale.",
    ],
    ctaLabel: "Accepter l'invitation administrateur",
    textInviteLine: "Vous êtes invité à devenir administrateur plateforme sur OSTRATA.",
    textHowToStart: "Pour commencer :",
    textSteps: [
      "1. Ouvrez votre lien personnel ci-dessous.",
      "2. Créez votre compte avec un mot de passe ou Google (ou connectez-vous si vous avez déjà un compte).",
      "3. Ouvrez Plateforme depuis la navigation principale.",
    ],
    textAccessLine: (access) => `Accès accordé : ${access}`,
    textExpiry: (expiryLabel) =>
      `Ce lien expire le ${expiryLabel} (${INVITE_TTL_DAYS} jours après l'envoi de l'invitation).`,
    footer: (expiryLabel) =>
      `Ce lien expire le ${expiryLabel}. Si vous n'attendiez pas cette invitation, vous pouvez ignorer cet e-mail.`,
  },
};

export function buildPlatformAdminInviteEmailContent(input: {
  recipientName: string;
  permissions: PlatformAdminPermissions;
  inviteUrl: string;
  expiresAt: string;
  locale?: PlatformAdminInviteLocale | string | null;
}): { subject: string; htmlContent: string; textContent: string } {
  const locale = normalizePlatformAdminInviteLocale(input.locale);
  const copy = COPY[locale];
  const recipientName = input.recipientName.trim();
  const greeting = recipientName ? copy.greetingNamed(recipientName) : copy.greetingGeneric;
  const expiryLabel = formatInviteExpiry(input.expiresAt, locale);
  const accessSummary = summarizePlatformAdminPermissions(input.permissions);

  const textGreeting = recipientName
    ? locale === "fr"
      ? `Bonjour ${recipientName},`
      : `Hi ${recipientName},`
    : locale === "fr"
      ? "Bonjour,"
      : "Hi there,";

  const textContent = [
    textGreeting,
    "",
    copy.textInviteLine,
    copy.textAccessLine(accessSummary),
    "",
    copy.textHowToStart,
    ...copy.textSteps,
    "",
    `${copy.ctaLabel}: ${input.inviteUrl}`,
    "",
    copy.textExpiry(expiryLabel),
    "",
    locale === "fr"
      ? "Si vous n'attendiez pas cette invitation, vous pouvez ignorer cet e-mail."
      : "If you were not expecting this invite, you can ignore this email.",
  ].join("\n");

  const htmlContent = emailShell({
    title: copy.title,
    greeting,
    intro: copy.intro,
    body: copy.body,
    bullets: [...copy.bullets, `Access: <strong>${escapeEmailHtml(accessSummary)}</strong>`],
    ctaLabel: copy.ctaLabel,
    ctaHref: input.inviteUrl,
    footer: copy.footer(expiryLabel),
  });

  return { subject: copy.subject, htmlContent, textContent };
}

export async function sendPlatformAdminInviteEmail(input: {
  email: string;
  recipientName: string;
  permissions: PlatformAdminPermissions;
  inviteUrl: string;
  expiresAt: string;
  locale?: PlatformAdminInviteLocale | string | null;
  requestOrigin?: string | null;
}): Promise<void> {
  const locale = normalizePlatformAdminInviteLocale(input.locale);
  const { subject, htmlContent, textContent } = buildPlatformAdminInviteEmailContent({
    recipientName: input.recipientName,
    permissions: input.permissions,
    inviteUrl: input.inviteUrl,
    expiresAt: input.expiresAt,
    locale,
  });

  await sendSafe("platform_admin_invite", {
    to: [{ email: input.email }],
    subject,
    textContent,
    htmlContent,
    tags: ["platform", "admin-invite", locale],
  });
}
