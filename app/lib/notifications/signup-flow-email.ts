import { sendBrevoTransactionalEmail } from "@/lib/notifications/brevo";
import {
  emailAbsoluteUrl,
  normalizeNotificationLocale,
  sendSafe,
  type NotificationLocale,
} from "@/lib/notifications/email-helpers";

const SIGN_IN_PATH = "/login";
const VERIFY_CODE_PATH = "/register?notice=verify_code";
const ONBOARDING_PATH = "/onboarding";
const SETUP_PATH = "/dashboard/settings";

/** Escapes user-controlled strings before interpolating into email HTML. */
export function escapeEmailHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

const COPY: Record<
  NotificationLocale,
  {
    confirmation: {
      subject: string;
      title: string;
      intro: string;
      body: string;
      bullets: string[];
      ctaLabel: string;
      footer: string;
      textContent: (signInPath: string) => string;
    };
    verification: {
      subject: string;
      title: string;
      greetingGeneric: string;
      greetingNamed: (name: string) => string;
      intro: string;
      footer: string;
      ctaLabel: string;
      textContent: (greeting: string, code: string) => string;
    };
    welcome: {
      subject: string;
      title: string;
      greetingGeneric: string;
      greetingNamed: (name: string) => string;
      intro: string;
      body: string;
      ctaLabel: string;
      textContent: (greeting: string, onboardingUrl: string) => string;
    };
    workspaceCreated: {
      subject: (workspaceName: string) => string;
      title: string;
      intro: (workspaceName: string) => string;
      body: string;
      ctaLabel: string;
      textContent: (workspaceName: string, setupUrl: string) => string;
    };
  }
> = {
  en: {
    confirmation: {
      subject: "Confirm your OSTRATA account",
      title: "Confirm your OSTRATA account",
      intro: "Your account was created.",
      body: "Verify your email first, then sign in to continue to onboarding.",
      bullets: [
        "Click the button below to complete verification.",
        "After verification, you can create or join a workspace.",
      ],
      ctaLabel: "Verify email",
      footer: "If you did not request this, you can ignore this email.",
      textContent: (signInPath) =>
        `Your account was created. Verify your email first, then sign in at ${signInPath} to continue.`,
    },
    verification: {
      subject: "Verify your OSTRATA email",
      title: "Verify your email",
      greetingGeneric: "Hi there,",
      greetingNamed: (name) => `Hi ${escapeEmailHtml(name)},`,
      intro: "Use the 6-digit code below to verify your account.",
      footer:
        "Codes expire in 20 minutes. After verification, you can continue to workspace setup.",
      ctaLabel: "Open verification page",
      textContent: (greeting, code) =>
        `${greeting} Your verification code is ${code}. Enter this 6-digit code on the verification page to continue.`,
    },
    welcome: {
      subject: "Welcome to OSTRATA",
      title: "Welcome to OSTRATA",
      greetingGeneric: "Hi there,",
      greetingNamed: (name) => `Hi ${escapeEmailHtml(name)},`,
      intro: "Your account is verified and ready.",
      body: "OSTRATA is built to help teams run operations with less friction: clear records, fast workflows, and AI assistance that stays practical. Continue to onboarding to create your workspace and start working.",
      ctaLabel: "Continue to onboarding",
      textContent: (greeting, onboardingUrl) =>
        `${greeting} Welcome to OSTRATA. Your account is verified and ready.\n\nOSTRATA is built to help teams run day-to-day operations with less friction: clear records, fast workflows, and AI assistance that stays practical.\n\nContinue to onboarding at ${onboardingUrl} to create or join your workspace.`,
    },
    workspaceCreated: {
      subject: (workspaceName) => `Workspace "${workspaceName}" is ready`,
      title: "Workspace created",
      intro: (workspaceName) =>
        `Your workspace <strong>${escapeEmailHtml(workspaceName)}</strong> is ready.`,
      body: "Open Setup to review workspace settings and copy your workspace code so teammates can request to join. Default objects and fields are already in place.",
      ctaLabel: "Open Setup",
      textContent: (workspaceName, setupUrl) =>
        `Your workspace "${workspaceName}" is ready.\n\nOpen Setup to review workspace settings and copy your workspace code so teammates can request to join. Default objects and fields are already in place.\n\n${setupUrl}`,
    },
  },
  fr: {
    confirmation: {
      subject: "Confirmez votre compte OSTRATA",
      title: "Confirmez votre compte OSTRATA",
      intro: "Votre compte a été créé.",
      body: "Vérifiez d'abord votre e-mail, puis connectez-vous pour continuer vers l'intégration.",
      bullets: [
        "Cliquez sur le bouton ci-dessous pour terminer la vérification.",
        "Après la vérification, vous pouvez créer ou rejoindre un espace de travail.",
      ],
      ctaLabel: "Vérifier l'e-mail",
      footer: "Si vous n'avez pas demandé ceci, vous pouvez ignorer cet e-mail.",
      textContent: (signInPath) =>
        `Votre compte a été créé. Vérifiez d'abord votre e-mail, puis connectez-vous sur ${signInPath} pour continuer.`,
    },
    verification: {
      subject: "Vérifiez votre e-mail OSTRATA",
      title: "Vérifiez votre e-mail",
      greetingGeneric: "Bonjour,",
      greetingNamed: (name) => `Bonjour ${escapeEmailHtml(name)},`,
      intro: "Utilisez le code à 6 chiffres ci-dessous pour vérifier votre compte.",
      footer:
        "Les codes expirent dans 20 minutes. Après la vérification, vous pouvez continuer vers la configuration de l'espace de travail.",
      ctaLabel: "Ouvrir la page de vérification",
      textContent: (greeting, code) =>
        `${greeting} Votre code de vérification est ${code}. Saisissez ce code à 6 chiffres sur la page de vérification pour continuer.`,
    },
    welcome: {
      subject: "Bienvenue sur OSTRATA",
      title: "Bienvenue sur OSTRATA",
      greetingGeneric: "Bonjour,",
      greetingNamed: (name) => `Bonjour ${escapeEmailHtml(name)},`,
      intro: "Votre compte est vérifié et prêt.",
      body: "OSTRATA aide les équipes à gérer leurs opérations avec moins de friction : des enregistrements clairs, des flux rapides et une assistance IA pragmatique. Continuez vers l'intégration pour créer votre espace de travail et commencer.",
      ctaLabel: "Continuer vers l'intégration",
      textContent: (greeting, onboardingUrl) =>
        `${greeting} Bienvenue sur OSTRATA. Votre compte est vérifié et prêt.\n\nOSTRATA aide les équipes à gérer leurs opérations quotidiennes avec moins de friction : des enregistrements clairs, des flux rapides et une assistance IA pragmatique.\n\nContinuez vers l'intégration sur ${onboardingUrl} pour créer ou rejoindre votre espace de travail.`,
    },
    workspaceCreated: {
      subject: (workspaceName) => `L'espace de travail « ${workspaceName} » est prêt`,
      title: "Espace de travail créé",
      intro: (workspaceName) =>
        `Votre espace de travail <strong>${escapeEmailHtml(workspaceName)}</strong> est prêt.`,
      body: "Ouvrez Configuration pour consulter les paramètres de l'espace et copier votre code afin que vos collègues puissent demander à rejoindre. Les objets et champs par défaut sont déjà en place.",
      ctaLabel: "Ouvrir Configuration",
      textContent: (workspaceName, setupUrl) =>
        `Votre espace de travail « ${workspaceName} » est prêt.\n\nOuvrez Configuration pour consulter les paramètres et copier votre code afin que vos collègues puissent demander à rejoindre. Les objets et champs par défaut sont déjà en place.\n\n${setupUrl}`,
    },
  },
};

export function emailShell(input: {
  greeting?: string;
  title: string;
  intro: string;
  body: string;
  bullets?: string[];
  ctaLabel?: string;
  ctaHref?: string;
  footer?: string;
}): string {
  const bullets =
    input.bullets && input.bullets.length > 0
      ? `<ul style="margin:14px 0 0;padding:0 0 0 18px;color:#d1d5db;font-size:14px;line-height:1.6;">
  ${input.bullets.map((item) => `<li style="margin:0 0 6px;">${item}</li>`).join("")}
</ul>`
      : "";
  const cta =
    input.ctaLabel && input.ctaHref
      ? `<p style="margin:20px 0 0;">
  <a href="${input.ctaHref}" style="display:inline-block;padding:10px 16px;border-radius:8px;background:#fbbf24;color:#111827;text-decoration:none;font-weight:600;font-size:14px;line-height:1.2;">
    ${input.ctaLabel}
  </a>
</p>`
      : "";
  const footer = input.footer
    ? `<p style="margin:16px 0 0;color:#9ca3af;font-size:12px;line-height:1.5;">${input.footer}</p>`
    : "";

  return `<!doctype html>
<html>
  <body style="margin:0;padding:0;background:#0b1020;font-family:Inter,Segoe UI,Roboto,Helvetica,Arial,sans-serif;color:#e5e7eb;">
    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="padding:24px 12px;background:#0b1020;">
      <tr>
        <td align="center">
          <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:560px;border:1px solid #1f2937;border-radius:12px;background:#111827;overflow:hidden;">
            <tr>
              <td style="padding:20px 24px;border-bottom:1px solid #1f2937;background:linear-gradient(180deg,#0f172a 0%,#111827 100%);">
                <p style="margin:0;color:#fbbf24;font-size:14px;font-weight:800;letter-spacing:.1em;text-transform:uppercase;">
                  OSTRATA
                </p>
                <h1 style="margin:8px 0 0;color:#f9fafb;font-size:22px;line-height:1.3;">${input.title}</h1>
              </td>
            </tr>
            <tr>
              <td style="padding:24px;">
                ${input.greeting ? `<p style="margin:0 0 12px;color:#e5e7eb;font-size:15px;line-height:1.6;">${input.greeting}</p>` : ""}
                <p style="margin:0 0 12px;color:#d1d5db;font-size:15px;line-height:1.6;">${input.intro}</p>
                <p style="margin:0;color:#d1d5db;font-size:15px;line-height:1.6;">${input.body}</p>
                ${bullets}
                ${cta}
                ${footer}
              </td>
            </tr>
          </table>
        </td>
      </tr>
    </table>
  </body>
</html>`;
}

export async function sendSignupConfirmationRequestedEmail(
  email: string,
  locale?: NotificationLocale | string | null,
): Promise<void> {
  const resolvedLocale = normalizeNotificationLocale(locale);
  const copy = COPY[resolvedLocale].confirmation;
  const verifyUrl = emailAbsoluteUrl(
    `${VERIFY_CODE_PATH}&email=${encodeURIComponent(email)}`,
    resolvedLocale,
  );

  await sendSafe("signup_confirmation_requested", {
    to: [{ email }],
    subject: copy.subject,
    textContent: copy.textContent(SIGN_IN_PATH),
    htmlContent: emailShell({
      title: copy.title,
      intro: copy.intro,
      body: copy.body,
      bullets: copy.bullets,
      ctaLabel: copy.ctaLabel,
      ctaHref: verifyUrl,
      footer: copy.footer,
    }),
    tags: ["signup", "confirm-requested", resolvedLocale],
  });
}

export async function sendSignupVerificationCodeEmail(input: {
  email: string;
  firstName?: string;
  code: string;
  locale?: NotificationLocale | string | null;
}): Promise<{ ok: true } | { ok: false; error: string }> {
  const locale = normalizeNotificationLocale(input.locale);
  const copy = COPY[locale].verification;
  const verifyUrl = emailAbsoluteUrl(
    `${VERIFY_CODE_PATH}&email=${encodeURIComponent(input.email)}`,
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
    tags: ["signup", "verify-code", locale],
  });

  if (!result.ok) {
    console.error("[notifications] signup_verification_code", result.error);
    if (result.error === "missing_brevo_config") {
      console.error(
        "[notifications] Brevo is not configured. Set BREVO_API_KEY and BREVO_SENDER_EMAIL on the Vercel project (not only team shared vars).",
      );
    }
  }

  return result;
}

export async function sendSignupWelcomeEmail(input: {
  email: string;
  firstName?: string;
  lastName?: string;
  locale?: NotificationLocale | string | null;
}): Promise<void> {
  const locale = normalizeNotificationLocale(input.locale);
  const copy = COPY[locale].welcome;
  const onboardingUrl = emailAbsoluteUrl(ONBOARDING_PATH, locale);
  const recipientName = [input.firstName?.trim(), input.lastName?.trim()]
    .filter(Boolean)
    .join(" ");
  const greeting = recipientName ? copy.greetingNamed(recipientName) : copy.greetingGeneric;
  const textGreeting = recipientName
    ? locale === "fr"
      ? `Bonjour ${recipientName},`
      : `Hi ${recipientName},`
    : locale === "fr"
      ? "Bonjour,"
      : "Hi there,";

  await sendSafe("signup_welcome", {
    to: [{ email: input.email }],
    subject: copy.subject,
    textContent: copy.textContent(textGreeting, onboardingUrl),
    htmlContent: emailShell({
      title: copy.title,
      greeting,
      intro: copy.intro,
      body: copy.body,
      ctaLabel: copy.ctaLabel,
      ctaHref: onboardingUrl,
    }),
    tags: ["signup", "welcome", locale],
  });
}

export async function sendWorkspaceCreatedEmail(
  email: string,
  workspaceName: string,
  locale?: NotificationLocale | string | null,
): Promise<void> {
  const resolvedLocale = normalizeNotificationLocale(locale);
  const copy = COPY[resolvedLocale].workspaceCreated;
  const setupUrl = emailAbsoluteUrl(SETUP_PATH, resolvedLocale);

  await sendSafe("workspace_created", {
    to: [{ email }],
    subject: copy.subject(workspaceName),
    textContent: copy.textContent(workspaceName, setupUrl),
    htmlContent: emailShell({
      title: copy.title,
      intro: copy.intro(workspaceName),
      body: copy.body,
      ctaLabel: copy.ctaLabel,
      ctaHref: setupUrl,
    }),
    tags: ["onboarding", "workspace-created", resolvedLocale],
  });
}
