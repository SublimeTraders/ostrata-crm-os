/**
 * Ostrata CRM OS stub — Brevo API callers delegate to the email adapter
 * (smtp | brevo | console) so existing imports keep working.
 */
import {
  canSendTransactionalEmail,
  sendTransactionalEmail,
} from "@/lib/notifications/email";

type BrevoRecipient = {
  email: string;
  name?: string;
};

type SendBrevoTransactionalEmailInput = {
  to: BrevoRecipient[];
  subject?: string;
  htmlContent?: string;
  textContent?: string;
  templateId?: number;
  params?: Record<string, unknown>;
  tags?: string[];
};

/** True when any transactional email path can send (including console). */
export function isBrevoConfigured(): boolean {
  return canSendTransactionalEmail();
}

export async function sendBrevoTransactionalEmail(
  input: SendBrevoTransactionalEmailInput,
): Promise<{ ok: true } | { ok: false; error: string }> {
  if (!isBrevoConfigured()) {
    return { ok: false, error: "missing_brevo_config" };
  }

  if (input.to.length === 0) {
    return { ok: false, error: "missing_recipient" };
  }

  // Template-only sends without subject/html: fall back to a console-friendly subject.
  if (typeof input.templateId === "number" && !input.subject?.trim()) {
    const recipients = input.to.map((r) => r.email);
    console.log("[email] brevo template send delegated", {
      templateId: input.templateId,
      to: recipients,
      params: input.params ?? null,
      tags: input.tags ?? null,
    });
    // Still route through adapter so console/smtp operators see the attempt.
    return sendTransactionalEmail({
      to: recipients,
      subject: `Template ${input.templateId}`,
      text: input.params
        ? `Brevo template ${input.templateId}\n${JSON.stringify(input.params, null, 2)}`
        : `Brevo template ${input.templateId}`,
      html: undefined,
    });
  }

  const subject = input.subject?.trim();
  if (!subject) {
    return { ok: false, error: "missing_subject" };
  }

  return sendTransactionalEmail({
    to: input.to.map((r) => r.email),
    subject,
    html: input.htmlContent,
    text: input.textContent,
  });
}
