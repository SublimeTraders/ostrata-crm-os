import {
  buildContactEmailContext,
} from "@/lib/ai/contact-email-context";
import { generateEmailDraft } from "@/lib/ai/generate-email-draft";
import { isWorkspaceGoogleDriveConnected } from "@/lib/integrations/google/workspace-google-connection";
import { sendUserGmailMessage } from "@/lib/integrations/google/google-gmail-client";
import { getMcpExecutorContext } from "@/lib/mcp/context";
import { mcpErrorResult, mcpTextResult } from "@/lib/mcp/helpers";
import { listCustomObjectSchemasEnsuringDefaults } from "@/lib/workspace/custom-object-schemas";

export async function mcpDraftEmailToContact(input: {
  contactId: string;
  instructions?: string;
  locale?: "en" | "fr";
}) {
  const ctx = getMcpExecutorContext();
  const { data: schemas, error } = await listCustomObjectSchemasEnsuringDefaults(
    ctx.supabase,
    ctx.orgId,
  );
  if (error) {
    return mcpErrorResult(error);
  }

  const locale = input.locale ?? "en";
  const contextResult = await buildContactEmailContext({
    supabase: ctx.supabase,
    organizationId: ctx.orgId,
    userId: ctx.userId,
    contactId: input.contactId,
    schemas,
    capabilities: ctx.capabilities,
    locale,
    instructions: input.instructions,
    driveConnected: await isWorkspaceGoogleDriveConnected(ctx.orgId),
  });
  if (!contextResult.ok) {
    return mcpErrorResult(contextResult.error);
  }

  const { data: org } = await ctx.supabase
    .from("organizations")
    .select("ai_model")
    .eq("id", ctx.orgId)
    .maybeSingle();

  const draftResult = await generateEmailDraft({
    organizationId: ctx.orgId,
    context: contextResult.context,
    instructions: input.instructions,
    locale,
    pilotModel: org?.ai_model ?? null,
  });
  if (!draftResult.ok) {
    return mcpErrorResult(draftResult.error);
  }

  return mcpTextResult({
    contactId: contextResult.context.contactId,
    contactName: contextResult.context.contactName,
    toEmail: contextResult.context.contactEmail,
    subject: draftResult.draft.subject,
    body: draftResult.draft.body,
    gmailConnected: contextResult.context.gmailConnected,
    fromEmail: contextResult.context.gmailAccountEmail,
    gmailHistoryCount: contextResult.context.gmailHistoryCount,
  });
}

export async function mcpSendEmail(input: {
  toEmail: string;
  subject: string;
  body: string;
  ccEmails?: string[];
}) {
  const ctx = getMcpExecutorContext();
  const to = input.toEmail.trim();
  const subject = input.subject.trim();
  const body = input.body.trim();
  if (!to || !subject || !body) {
    return mcpErrorResult("toEmail, subject, and body are required.");
  }

  const result = await sendUserGmailMessage({
    organizationId: ctx.orgId,
    userId: ctx.userId,
    to,
    cc: input.ccEmails,
    subject,
    body,
  });

  if (!result.ok) {
    return mcpErrorResult(result.error);
  }

  return mcpTextResult({
    ok: true,
    messageId: result.messageId ?? null,
    to,
    subject,
  });
}
