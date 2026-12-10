import { sendSafe } from "@/lib/notifications/email-helpers";
import { emailShell, escapeEmailHtml } from "@/lib/notifications/signup-flow-email";
import { PLATFORM_OWNER_INVITE_TTL_MS } from "@/lib/admin/platform-owner-invite-token";
import {
  isPlatformOwnerInviteSeatExpiryMode,
  type PlatformOwnerInviteSeatExpiryMode,
} from "@/lib/admin/platform-owner-invite-seats";

export type PlatformOwnerInviteLocale = "en" | "fr";

const INVITE_TTL_DAYS = Math.round(PLATFORM_OWNER_INVITE_TTL_MS / (24 * 60 * 60 * 1000));

export function normalizePlatformOwnerInviteLocale(
  value: string | null | undefined,
): PlatformOwnerInviteLocale {
  return value === "fr" ? "fr" : "en";
}

function formatInviteExpiry(iso: string, locale: PlatformOwnerInviteLocale): string {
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

function formatAbsoluteSeatExpiry(
  iso: string,
  locale: PlatformOwnerInviteLocale,
): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) {
    return locale === "fr" ? "date à confirmer" : "date to be confirmed";
  }
  return date.toLocaleString(locale === "fr" ? "fr-FR" : "en-GB", {
    day: "2-digit",
    month: "2-digit",
    year: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
  });
}

/** Human-readable seat allocation line for invite emails (plain text, not HTML-escaped). */
export function formatInviteSeatAllocationCopy(input: {
  seatCount: number;
  seatExpiryMode: PlatformOwnerInviteSeatExpiryMode;
  seatExpiresAt?: string | null;
  locale: PlatformOwnerInviteLocale;
}): string {
  const count = Number.isInteger(input.seatCount) && input.seatCount >= 1 ? input.seatCount : 1;
  const mode = isPlatformOwnerInviteSeatExpiryMode(input.seatExpiryMode)
    ? input.seatExpiryMode
    : "30_days";

  if (input.locale === "fr") {
    const seatsLabel = count === 1 ? "1 siège" : `${count} sièges`;
    if (mode === "never") {
      return `Votre espace de travail inclura ${seatsLabel}, sans date d'expiration.`;
    }
    if (mode === "30_days") {
      return `Votre espace de travail inclura ${seatsLabel}, valables 30 jours à compter de l'acceptation de cette invitation.`;
    }
    const when = formatAbsoluteSeatExpiry(input.seatExpiresAt ?? "", "fr");
    return `Votre espace de travail inclura ${seatsLabel}, valables jusqu'au ${when}.`;
  }

  const seatsLabel = count === 1 ? "1 seat" : `${count} seats`;
  if (mode === "never") {
    return `Your workspace will include ${seatsLabel} with no expiry.`;
  }
  if (mode === "30_days") {
    return `Your workspace will include ${seatsLabel}, expiring 30 days after you accept this invite.`;
  }
  const when = formatAbsoluteSeatExpiry(input.seatExpiresAt ?? "", "en");
  return `Your workspace will include ${seatsLabel}, valid until ${when}.`;
}

const COPY: Record<
  PlatformOwnerInviteLocale,
  {
    greetingNamed: (name: string) => string;
    greetingGeneric: string;
    subject: (companyName: string) => string;
    title: string;
    intro: (companyName: string) => string;
    betaNotice: string;
    bodyAfterBeta: string;
    bullets: string[];
    ctaLabel: string;
    textInviteLine: (companyName: string) => string;
    textHowToStart: string;
    textSteps: string[];
    textCreateWorkspace: string;
    textExpiry: (expiryLabel: string) => string;
    footer: (expiryLabel: string) => string;
  }
> = {
  en: {
    greetingNamed: (name) => `Hi ${escapeEmailHtml(name)},`,
    greetingGeneric: "Hi there,",
    subject: (companyName) => `You're invited to set up ${companyName} on OSTRATA`,
    title: "Welcome to OSTRATA",
    intro: (companyName) =>
      `You've been invited to set up <strong>${escapeEmailHtml(companyName)}</strong> on OSTRATA.`,
    betaNotice:
      "OSTRATA is currently in beta. All use of the platform is free until further notice.",
    bodyAfterBeta:
      "Use your personal link below to create your account and launch your workspace.",
    bullets: [
      "Open the link and complete your profile with a secure password or Google.",
      "If you already have an OSTRATA account, sign in with that email when prompted.",
      "After setup, open <strong>Operations</strong> to start working in your workspace.",
    ],
    ctaLabel: "Create your workspace",
    textInviteLine: (companyName) =>
      `You've been invited to create the workspace "${companyName}" on OSTRATA.`,
    textHowToStart: "How to get started:",
    textSteps: [
      "1. Open your personal link below.",
      "2. Create your account with a password or Google (or sign in if you already have one).",
      "3. Your workspace will be ready in Operations.",
    ],
    textCreateWorkspace: "Create your workspace:",
    textExpiry: (expiryLabel) =>
      `This link expires on ${expiryLabel} (${INVITE_TTL_DAYS} days after the invite is sent).`,
    footer: (expiryLabel) =>
      `This link expires on ${expiryLabel}. If you were not expecting this invite, you can ignore this email.`,
  },
  fr: {
    greetingNamed: (name) => `Bonjour ${escapeEmailHtml(name)},`,
    greetingGeneric: "Bonjour,",
    subject: (companyName) =>
      `Vous êtes invité à configurer ${companyName} sur OSTRATA`,
    title: "Bienvenue sur OSTRATA",
    intro: (companyName) =>
      `Vous êtes invité à configurer <strong>${escapeEmailHtml(companyName)}</strong> sur OSTRATA.`,
    betaNotice:
      "OSTRATA est actuellement en version bêta. Pour l'instant, profitez de la plateforme gratuitement.",
    bodyAfterBeta:
      "Utilisez votre lien personnel ci-dessous pour créer votre compte et lancer votre espace de travail.",
    bullets: [
      "Ouvrez le lien et complétez votre profil avec un mot de passe sécurisé ou Google.",
      "Si vous avez déjà un compte OSTRATA, connectez-vous avec cette adresse e-mail lorsque cela vous est demandé.",
      "Après la configuration, ouvrez <strong>Opérations</strong> pour commencer à travailler dans votre espace.",
    ],
    ctaLabel: "Créer votre espace de travail",
    textInviteLine: (companyName) =>
      `Vous êtes invité à créer l'espace de travail « ${companyName} » sur OSTRATA.`,
    textHowToStart: "Pour commencer :",
    textSteps: [
      "1. Ouvrez votre lien personnel ci-dessous.",
      "2. Créez votre compte avec un mot de passe ou Google (ou connectez-vous si vous avez déjà un compte).",
      "3. Votre espace de travail sera prêt dans Opérations.",
    ],
    textCreateWorkspace: "Créer votre espace de travail :",
    textExpiry: (expiryLabel) =>
      `Ce lien expire le ${expiryLabel} (${INVITE_TTL_DAYS} jours après l'envoi de l'invitation).`,
    footer: (expiryLabel) =>
      `Ce lien expire le ${expiryLabel}. Si vous n'attendiez pas cette invitation, vous pouvez ignorer cet e-mail.`,
  },
};

export type PlatformOwnerInviteEmailSeatInput = {
  seatCount: number;
  seatExpiryMode: PlatformOwnerInviteSeatExpiryMode;
  seatExpiresAt?: string | null;
};

export function buildPlatformOwnerInviteEmailContent(input: {
  recipientName: string;
  companyName: string;
  inviteUrl: string;
  expiresAt: string;
  locale?: PlatformOwnerInviteLocale | string | null;
  seatCount: number;
  seatExpiryMode: PlatformOwnerInviteSeatExpiryMode;
  seatExpiresAt?: string | null;
}): { subject: string; htmlContent: string; textContent: string } {
  const locale = normalizePlatformOwnerInviteLocale(input.locale);
  const copy = COPY[locale];
  const recipientName = input.recipientName.trim();
  const companyName = input.companyName.trim();
  const greeting = recipientName
    ? copy.greetingNamed(recipientName)
    : copy.greetingGeneric;
  const expiryLabel = formatInviteExpiry(input.expiresAt, locale);
  const seatAllocation = formatInviteSeatAllocationCopy({
    seatCount: input.seatCount,
    seatExpiryMode: input.seatExpiryMode,
    seatExpiresAt: input.seatExpiresAt,
    locale,
  });
  const subject = copy.subject(companyName);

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
    copy.textInviteLine(companyName),
    seatAllocation,
    "",
    copy.betaNotice,
    "",
    copy.textHowToStart,
    ...copy.textSteps,
    "",
    `${copy.textCreateWorkspace} ${input.inviteUrl}`,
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
    intro: copy.intro(companyName),
    body: `${escapeEmailHtml(copy.betaNotice)} ${copy.bodyAfterBeta}<br /><br /><strong>${escapeEmailHtml(seatAllocation)}</strong>`,
    bullets: copy.bullets,
    ctaLabel: copy.ctaLabel,
    ctaHref: input.inviteUrl,
    footer: copy.footer(expiryLabel),
  });

  return { subject, htmlContent, textContent };
}

export async function sendPlatformOwnerInviteEmail(input: {
  email: string;
  recipientName: string;
  companyName: string;
  inviteUrl: string;
  expiresAt: string;
  locale?: PlatformOwnerInviteLocale | string | null;
  seatCount: number;
  seatExpiryMode: PlatformOwnerInviteSeatExpiryMode;
  seatExpiresAt?: string | null;
  requestOrigin?: string | null;
}): Promise<void> {
  const locale = normalizePlatformOwnerInviteLocale(input.locale);
  const { subject, htmlContent, textContent } = buildPlatformOwnerInviteEmailContent({
    recipientName: input.recipientName,
    companyName: input.companyName,
    inviteUrl: input.inviteUrl,
    expiresAt: input.expiresAt,
    locale,
    seatCount: input.seatCount,
    seatExpiryMode: input.seatExpiryMode,
    seatExpiresAt: input.seatExpiresAt,
  });

  await sendSafe("platform_owner_invite", {
    to: [{ email: input.email }],
    subject,
    textContent,
    htmlContent,
    tags: ["platform", "owner-invite", locale],
  });
}
