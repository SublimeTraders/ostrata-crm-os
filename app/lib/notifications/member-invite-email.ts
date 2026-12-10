import {
  emailAbsoluteUrl,
  normalizeNotificationLocale,
  sendSafe,
  type NotificationLocale,
} from "@/lib/notifications/email-helpers";
import { emailShell, escapeEmailHtml } from "@/lib/notifications/signup-flow-email";
import { MEMBER_INVITE_TTL_MS } from "@/lib/workspace/member-invite-token";

const SIGN_IN_PATH = "/login";
const INVITE_TTL_HOURS = Math.round(MEMBER_INVITE_TTL_MS / (60 * 60 * 1000));

function formatInviteExpiry(iso: string, locale: NotificationLocale): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) {
    return locale === "fr"
      ? `${INVITE_TTL_HOURS} heures après l'envoi de l'invitation`
      : `${INVITE_TTL_HOURS} hours from when the invite was sent`;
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
  NotificationLocale,
  {
    greeting: string;
    subject: (workspaceName: string) => string;
    title: (workspaceName: string) => string;
    intro: (workspaceName: string) => string;
    body: (invitedByLabel: string, permissionProfileName: string) => string;
    bullets: string[];
    ctaLabel: string;
    footer: (expiryLabel: string) => string;
    textInviteLine: (workspaceName: string) => string;
    textInvitedBy: string;
    textAccessProfile: string;
    textHowToStart: string;
    textSteps: string[];
    textJoinLink: string;
    textExpiry: (expiryLabel: string) => string;
    textSignInHint: (signInUrl: string) => string;
    textIgnore: string;
  }
> = {
  en: {
    greeting: "Hi there,",
    subject: (workspaceName) => `You're invited to join ${workspaceName} on OSTRATA`,
    title: (workspaceName) => `Join ${escapeEmailHtml(workspaceName)}`,
    intro: (workspaceName) =>
      `You've been invited to join <strong>${escapeEmailHtml(workspaceName)}</strong> on OSTRATA.`,
    body: (invitedByLabel, permissionProfileName) =>
      `<strong>${escapeEmailHtml(invitedByLabel)}</strong> added you with the <strong>${escapeEmailHtml(permissionProfileName)}</strong> profile. Use your personal link below to create your account and access the workspace.`,
    bullets: [
      "Open the join link and complete your profile (name and password).",
      "If you already have an OSTRATA account, sign in with that email when prompted.",
      "After joining, open <strong>Operations</strong> to start working in the workspace.",
    ],
    ctaLabel: "Accept invite & join",
    footer: (expiryLabel) =>
      `This link expires on ${expiryLabel}. If you were not expecting this invite, you can ignore this email.`,
    textInviteLine: (workspaceName) =>
      `You've been invited to join the workspace "${workspaceName}" on OSTRATA.`,
    textInvitedBy: "Invited by:",
    textAccessProfile: "Access profile:",
    textHowToStart: "How to get started:",
    textSteps: [
      "1. Open your personal join link below.",
      "2. Enter your name and create a password (or sign in if you already have an account).",
      "3. After joining, open Operations to start working in the workspace.",
    ],
    textJoinLink: "Join link:",
    textExpiry: (expiryLabel) =>
      `This link expires on ${expiryLabel} (${INVITE_TTL_HOURS} hours after the invite is sent).`,
    textSignInHint: (signInUrl) =>
      `If you already have an account, sign in at ${signInUrl} after accepting the invite.`,
    textIgnore: "If you were not expecting this invite, you can ignore this email.",
  },
  fr: {
    greeting: "Bonjour,",
    subject: (workspaceName) =>
      `Vous êtes invité à rejoindre ${workspaceName} sur OSTRATA`,
    title: (workspaceName) => `Rejoindre ${escapeEmailHtml(workspaceName)}`,
    intro: (workspaceName) =>
      `Vous êtes invité à rejoindre <strong>${escapeEmailHtml(workspaceName)}</strong> sur OSTRATA.`,
    body: (invitedByLabel, permissionProfileName) =>
      `<strong>${escapeEmailHtml(invitedByLabel)}</strong> vous a ajouté avec le profil <strong>${escapeEmailHtml(permissionProfileName)}</strong>. Utilisez votre lien personnel ci-dessous pour créer votre compte et accéder à l'espace de travail.`,
    bullets: [
      "Ouvrez le lien d'invitation et complétez votre profil (nom et mot de passe).",
      "Si vous avez déjà un compte OSTRATA, connectez-vous avec cette adresse e-mail lorsque cela vous est demandé.",
      "Après avoir rejoint l'espace, ouvrez <strong>Opérations</strong> pour commencer à travailler.",
    ],
    ctaLabel: "Accepter l'invitation et rejoindre",
    footer: (expiryLabel) =>
      `Ce lien expire le ${expiryLabel}. Si vous n'attendiez pas cette invitation, vous pouvez ignorer cet e-mail.`,
    textInviteLine: (workspaceName) =>
      `Vous êtes invité à rejoindre l'espace de travail « ${workspaceName} » sur OSTRATA.`,
    textInvitedBy: "Invité par :",
    textAccessProfile: "Profil d'accès :",
    textHowToStart: "Pour commencer :",
    textSteps: [
      "1. Ouvrez votre lien personnel ci-dessous.",
      "2. Saisissez votre nom et créez un mot de passe (ou connectez-vous si vous avez déjà un compte).",
      "3. Après avoir rejoint l'espace, ouvrez Opérations pour commencer à travailler.",
    ],
    textJoinLink: "Lien d'invitation :",
    textExpiry: (expiryLabel) =>
      `Ce lien expire le ${expiryLabel} (${INVITE_TTL_HOURS} heures après l'envoi de l'invitation).`,
    textSignInHint: (signInUrl) =>
      `Si vous avez déjà un compte, connectez-vous sur ${signInUrl} après avoir accepté l'invitation.`,
    textIgnore: "Si vous n'attendiez pas cette invitation, vous pouvez ignorer cet e-mail.",
  },
};

export async function sendWorkspaceMemberInviteEmail(input: {
  email: string;
  workspaceName: string;
  invitedByLabel: string;
  permissionProfileName: string;
  inviteUrl: string;
  expiresAt: string;
  locale?: NotificationLocale | string | null;
  requestOrigin?: string | null;
}): Promise<void> {
  const locale = normalizeNotificationLocale(input.locale);
  const copy = COPY[locale];
  const signInUrl = emailAbsoluteUrl(SIGN_IN_PATH, locale, input.requestOrigin ?? null);
  const expiryLabel = formatInviteExpiry(input.expiresAt, locale);
  const subject = copy.subject(input.workspaceName);

  const textContent = [
    copy.textInviteLine(input.workspaceName),
    "",
    `${copy.textInvitedBy} ${input.invitedByLabel}`,
    `${copy.textAccessProfile} ${input.permissionProfileName}`,
    "",
    copy.textHowToStart,
    ...copy.textSteps,
    "",
    `${copy.textJoinLink} ${input.inviteUrl}`,
    "",
    copy.textExpiry(expiryLabel),
    copy.textSignInHint(signInUrl),
    "",
    copy.textIgnore,
  ].join("\n");

  await sendSafe("workspace_member_invite", {
    to: [{ email: input.email }],
    subject,
    textContent,
    htmlContent: emailShell({
      title: copy.title(input.workspaceName),
      greeting: copy.greeting,
      intro: copy.intro(input.workspaceName),
      body: copy.body(input.invitedByLabel, input.permissionProfileName),
      bullets: copy.bullets,
      ctaLabel: copy.ctaLabel,
      ctaHref: input.inviteUrl,
      footer: copy.footer(expiryLabel),
    }),
    tags: ["workspace", "member-invite", locale],
  });
}
