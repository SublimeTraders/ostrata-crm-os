/**
 * Self-hosted transactional email adapter.
 *
 * Provider resolution (`EMAIL_PROVIDER`):
 * - smtp | brevo | console (explicit)
 * - else smtp when SMTP_HOST is set
 * - else console
 */

export type EmailProvider = "smtp" | "brevo" | "console";

export type SendTransactionalEmailInput = {
  to: string | string[];
  subject: string;
  html?: string;
  text?: string;
};

export type SendTransactionalEmailResult =
  | { ok: true }
  | { ok: false; error: string };

const BREVO_API_URL = "https://api.brevo.com/v3/smtp/email";
const BREVO_SENDER_NAME = "Ostrata account";

function brevoApiKey(): string {
  return process.env.BREVO_API_KEY?.trim() ?? "";
}

function brevoSenderEmail(): string {
  return process.env.BREVO_SENDER_EMAIL?.trim() ?? "";
}

function smtpHost(): string {
  return process.env.SMTP_HOST?.trim() ?? "";
}

function normalizeRecipients(to: string | string[]): string[] {
  const list = Array.isArray(to) ? to : [to];
  return list.map((entry) => entry.trim()).filter(Boolean);
}

export function resolveEmailProvider(): EmailProvider {
  const explicit = process.env.EMAIL_PROVIDER?.trim().toLowerCase();
  if (explicit === "smtp" || explicit === "brevo" || explicit === "console") {
    return explicit;
  }
  if (smtpHost()) {
    return "smtp";
  }
  return "console";
}

/**
 * True when a real delivery backend is configured (SMTP host or Brevo keys).
 * Console logging alone does not count — used by signup autoconfirm.
 */
export function isEmailConfigured(): boolean {
  const provider = resolveEmailProvider();
  if (provider === "smtp") {
    return Boolean(smtpHost());
  }
  if (provider === "brevo") {
    return Boolean(brevoApiKey() && brevoSenderEmail());
  }
  return false;
}

/** True when sendTransactionalEmail can run (includes console). */
export function canSendTransactionalEmail(): boolean {
  const provider = resolveEmailProvider();
  if (provider === "console") return true;
  return isEmailConfigured();
}

function extractSixDigitCodes(body: string): string[] {
  const matches = body.match(/\b\d{6}\b/g);
  return matches ? [...new Set(matches)] : [];
}

async function sendViaConsole(
  input: SendTransactionalEmailInput,
  recipients: string[],
): Promise<SendTransactionalEmailResult> {
  const body = `${input.text ?? ""}\n${input.html ?? ""}`;
  const codes = extractSixDigitCodes(body);
  console.log("[email:console] transactional email", {
    to: recipients,
    subject: input.subject,
    text: input.text ?? null,
    html: input.html ?? null,
    codes: codes.length > 0 ? codes : undefined,
  });
  if (codes.length > 0) {
    console.log("[email:console] verification codes:", codes.join(", "));
  }
  return { ok: true };
}

async function sendViaBrevo(
  input: SendTransactionalEmailInput,
  recipients: string[],
): Promise<SendTransactionalEmailResult> {
  if (!brevoApiKey() || !brevoSenderEmail()) {
    return { ok: false, error: "missing_brevo_config" };
  }

  const payload: Record<string, unknown> = {
    sender: {
      name: BREVO_SENDER_NAME,
      email: brevoSenderEmail(),
    },
    to: recipients.map((email) => ({ email })),
    subject: input.subject.trim(),
  };

  if (input.html?.trim()) {
    payload.htmlContent = input.html.trim();
  }
  if (input.text?.trim()) {
    payload.textContent = input.text.trim();
  }

  try {
    const response = await fetch(BREVO_API_URL, {
      method: "POST",
      headers: {
        accept: "application/json",
        "content-type": "application/json",
        "api-key": brevoApiKey(),
      },
      body: JSON.stringify(payload),
    });

    if (!response.ok) {
      const body = await response.text();
      return { ok: false, error: `brevo_http_${response.status}: ${body}` };
    }

    return { ok: true };
  } catch (error) {
    const message = error instanceof Error ? error.message : "unknown_brevo_error";
    return { ok: false, error: message };
  }
}

async function sendViaSmtp(
  input: SendTransactionalEmailInput,
  recipients: string[],
): Promise<SendTransactionalEmailResult> {
  if (!smtpHost()) {
    return { ok: false, error: "missing_smtp_config" };
  }

  // nodemailer is optional — load via runtime import so builds succeed without it.
  type TransportFactory = (options: Record<string, unknown>) => {
    sendMail: (mail: Record<string, unknown>) => Promise<unknown>;
  };
  let createTransport: TransportFactory;
  try {
    const dynamicImport = new Function(
      "specifier",
      "return import(specifier)",
    ) as (specifier: string) => Promise<{
      createTransport?: TransportFactory;
      default?: { createTransport?: TransportFactory };
    }>;
    const mod = await dynamicImport("nodemailer");
    const fn = mod.createTransport ?? mod.default?.createTransport;
    if (!fn) {
      return {
        ok: false,
        error:
          "nodemailer_not_installed: run `npm install nodemailer` to enable SMTP",
      };
    }
    createTransport = fn;
  } catch {
    return {
      ok: false,
      error:
        "nodemailer_not_installed: run `npm install nodemailer` to enable SMTP",
    };
  }

  const port = Number(process.env.SMTP_PORT?.trim() || "587");
  const user = process.env.SMTP_USER?.trim() || undefined;
  const pass = process.env.SMTP_PASS?.trim() || undefined;
  const from =
    process.env.SMTP_FROM?.trim() ||
    user ||
    `noreply@${smtpHost()}`;

  const transport = createTransport({
    host: smtpHost(),
    port: Number.isFinite(port) ? port : 587,
    secure: port === 465,
    auth: user ? { user, pass } : undefined,
  });

  try {
    await transport.sendMail({
      from,
      to: recipients.join(", "),
      subject: input.subject,
      text: input.text,
      html: input.html,
    });
    return { ok: true };
  } catch (error) {
    const message = error instanceof Error ? error.message : "unknown_smtp_error";
    return { ok: false, error: message };
  }
}

export async function sendTransactionalEmail(
  input: SendTransactionalEmailInput,
): Promise<SendTransactionalEmailResult> {
  const recipients = normalizeRecipients(input.to);
  if (recipients.length === 0) {
    return { ok: false, error: "missing_recipient" };
  }
  if (!input.subject?.trim()) {
    return { ok: false, error: "missing_subject" };
  }

  const provider = resolveEmailProvider();
  if (provider === "brevo") {
    return sendViaBrevo(input, recipients);
  }
  if (provider === "smtp") {
    return sendViaSmtp(input, recipients);
  }
  return sendViaConsole(input, recipients);
}

/** Alias for diagnostics / health checks. */
export function getEmailProvider(): EmailProvider {
  return resolveEmailProvider();
}
