"use server";

import { unstable_noStore } from "next/cache";

import {
  buildContactEmailContext,
  type ContactEmailContextSource,
} from "@/lib/ai/contact-email-context";
import { generateEmailDraft } from "@/lib/ai/generate-email-draft";
import { getEffectiveGmailStatus } from "@/lib/integrations/composio/gmail-status";
import { isWorkspaceGoogleDriveConnected } from "@/lib/integrations/google/workspace-google-connection";
import { sendUserGmailMessage } from "@/lib/integrations/google/google-gmail-client";
import { getAppLocale } from "@/lib/i18n/locale";
import { loadPilotAccessContext } from "@/lib/operations/pilot-access-context";
import type {
  PilotEmailComposeCcContact,
  PilotEmailComposeFromAccount,
  PilotEmailComposeMeta,
} from "@/lib/operations/types";
import { createClient } from "@/lib/supabase/server";
import {
  CONTACT_EMAIL_FIELD_API,
  CONTACTS_OBJECT_NAME,
} from "@/lib/workspace/contacts-schema";
import type { CustomObjectSchemaListItem } from "@/lib/workspace/custom-object-schemas";
import { getPilotRecord } from "@/lib/workspace/pilot-records";
import { requireWorkspaceMembership } from "@/lib/workspace/membership";
import type { PermissionCapabilities } from "@/lib/workspace/permission-profiles";
import { canReadField } from "@/lib/workspace/permission-resolution";
import type { EffectiveGmailStatus } from "@/lib/integrations/composio/gmail-status";

function findContactsSchema(schemas: CustomObjectSchemaListItem[]) {
  return schemas.find((s) => s.name === CONTACTS_OBJECT_NAME) ?? null;
}

function resolveFromSender(
  gmailStatus: EffectiveGmailStatus,
  preferredConnectionId?: string | null,
): {
  fromEmail: string | null;
  fromConnectionId: string | null;
  fromAccounts: PilotEmailComposeFromAccount[];
} {
  const fromAccounts = gmailStatus.fromAccounts;
  const preferred = preferredConnectionId?.trim() || null;
  const selected =
    (preferred
      ? fromAccounts.find((account) => account.connectionId === preferred)
      : null) ??
    (gmailStatus.primaryConnectionId
      ? fromAccounts.find(
          (account) => account.connectionId === gmailStatus.primaryConnectionId,
        )
      : null) ??
    fromAccounts[0] ??
    null;
  return {
    fromAccounts,
    fromConnectionId: selected?.connectionId ?? gmailStatus.primaryConnectionId,
    fromEmail: selected?.email ?? gmailStatus.googleAccountEmail,
  };
}

async function resolveContactEmail(
  supabase: Awaited<ReturnType<typeof createClient>>,
  organizationId: string,
  contactsSchema: CustomObjectSchemaListItem,
  contactId: string,
): Promise<{ ok: true; email: string; name: string } | { ok: false; error: string }> {
  const result = await getPilotRecord(supabase, {
    organizationId,
    schema: contactsSchema,
    recordId: contactId,
  });
  if (!result.ok) {
    return { ok: false, error: result.error };
  }
  const email = String(result.record.customData[CONTACT_EMAIL_FIELD_API] ?? "").trim();
  return { ok: true, email, name: result.record.name };
}

export async function resolveContactIdFromCase(input: {
  caseSchemaId: string;
  caseRecordId: string;
}): Promise<{ ok: true; contactId: string } | { ok: false; error: string }> {
  unstable_noStore();
  const membership = await requireWorkspaceMembership();
  const supabase = await createClient();
  const access = await loadPilotAccessContext();
  if (!access.ok) {
    return { ok: false, error: access.error };
  }

  const caseSchema = access.context.allSchemas.find((s) => s.id === input.caseSchemaId);
  const contactsSchema = findContactsSchema(access.context.allSchemas);
  if (!caseSchema || !contactsSchema) {
    return { ok: false, error: "Case or Contacts object not found." };
  }

  const caseResult = await getPilotRecord(supabase, {
    organizationId: membership.organizationId,
    schema: caseSchema,
    recordId: input.caseRecordId,
  });
  if (!caseResult.ok) {
    return { ok: false, error: caseResult.error };
  }

  const contactId = String(caseResult.record.customData.contact ?? "").trim();
  if (!contactId) {
    return { ok: false, error: "This case has no linked contact." };
  }

  return { ok: true, contactId };
}

async function loadCcContacts(input: {
  organizationId: string;
  supabase: Awaited<ReturnType<typeof createClient>>;
  contactsSchema: CustomObjectSchemaListItem;
  ccContactIds: string[];
}): Promise<PilotEmailComposeCcContact[]> {
  const out: PilotEmailComposeCcContact[] = [];
  for (const contactId of input.ccContactIds) {
    const resolved = await resolveContactEmail(
      input.supabase,
      input.organizationId,
      input.contactsSchema,
      contactId,
    );
    if (resolved.ok && resolved.email) {
      out.push({ contactId, name: resolved.name, email: resolved.email });
    }
  }
  return out;
}

async function buildEmailComposePanelMeta(input: {
  supabase: Awaited<ReturnType<typeof createClient>>;
  organizationId: string;
  userId: string;
  contactsSchema: CustomObjectSchemaListItem;
  capabilities: PermissionCapabilities;
  contactId?: string;
  contactNameHint?: string;
  instructions?: string;
  subject?: string;
  sourceRecord?: ContactEmailContextSource;
  ccContactIds?: string[];
}): Promise<
  | { ok: true; meta: PilotEmailComposeMeta }
  | { ok: false; error: string }
> {
  let contactId = input.contactId?.trim() ?? "";
  let contactName = input.contactNameHint?.trim() ?? "";
  let toEmail = "";

  if (contactId) {
    const contactResult = await getPilotRecord(input.supabase, {
      organizationId: input.organizationId,
      schema: input.contactsSchema,
      recordId: contactId,
    });
    if (!contactResult.ok) {
      return { ok: false, error: contactResult.error };
    }
    contactId = contactResult.record.id;
    contactName = contactResult.record.name;
    const canReadEmail = canReadField(
      input.capabilities,
      input.contactsSchema.id,
      CONTACT_EMAIL_FIELD_API,
    );
    toEmail = canReadEmail
      ? String(contactResult.record.customData[CONTACT_EMAIL_FIELD_API] ?? "").trim()
      : "";
  }

  const gmailStatus = await getEffectiveGmailStatus({
    organizationId: input.organizationId,
    userId: input.userId,
  });
  const from = resolveFromSender(gmailStatus);

  const cc = await loadCcContacts({
    organizationId: input.organizationId,
    supabase: input.supabase,
    contactsSchema: input.contactsSchema,
    ccContactIds: input.ccContactIds ?? [],
  });

  return {
    ok: true,
    meta: {
      type: "email_compose",
      status: "draft",
      contactId,
      contactName,
      toEmail,
      cc,
      subject: input.subject?.trim() || "",
      body: "",
      instructions: input.instructions?.trim() || undefined,
      fromEmail: from.fromEmail,
      fromConnectionId: from.fromConnectionId,
      fromAccounts: from.fromAccounts,
      gmailConnected: gmailStatus.gmailConnected,
      sourceRecord: input.sourceRecord,
    },
  };
}

export async function openEmailComposePanelAction(input: {
  contactId?: string;
  contactNameHint?: string;
  instructions?: string;
  subject?: string;
  sourceRecord?: ContactEmailContextSource;
  ccContactIds?: string[];
}): Promise<
  | { ok: true; meta: PilotEmailComposeMeta }
  | { ok: false; error: string }
> {
  unstable_noStore();
  const membership = await requireWorkspaceMembership();
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    return { ok: false, error: "Not signed in." };
  }

  const access = await loadPilotAccessContext();
  if (!access.ok) {
    return { ok: false, error: access.error };
  }

  const contactsSchema = findContactsSchema(access.context.allSchemas);
  if (!contactsSchema) {
    return { ok: false, error: "Contacts object is not available." };
  }

  return buildEmailComposePanelMeta({
    supabase,
    organizationId: membership.organizationId,
    userId: user.id,
    contactsSchema,
    capabilities: access.context.capabilities,
    contactId: input.contactId,
    contactNameHint: input.contactNameHint,
    instructions: input.instructions,
    subject: input.subject,
    sourceRecord: input.sourceRecord,
    ccContactIds: input.ccContactIds,
  });
}

export async function startEmailComposeAction(input: {
  contactId: string;
  instructions?: string;
  subject?: string;
  sourceRecord?: ContactEmailContextSource;
  ccContactIds?: string[];
  /** When true, generate subject/body with AI before opening compose. Default false — user confirms in the panel. */
  generateDraft?: boolean;
}): Promise<
  | { ok: true; meta: PilotEmailComposeMeta; intro: string }
  | { ok: false; error: string }
> {
  unstable_noStore();
  const membership = await requireWorkspaceMembership();
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    return { ok: false, error: "Not signed in." };
  }

  const access = await loadPilotAccessContext();
  if (!access.ok) {
    return { ok: false, error: access.error };
  }

  const locale = await getAppLocale();
  const contactsSchema = findContactsSchema(access.context.allSchemas);
  if (!contactsSchema) {
    return { ok: false, error: "Contacts object is not available." };
  }

  const generateDraft = input.generateDraft === true;

  if (!generateDraft) {
    const panel = await openEmailComposePanelAction({
      contactId: input.contactId,
      instructions: input.instructions,
      subject: input.subject,
      sourceRecord: input.sourceRecord,
      ccContactIds: input.ccContactIds,
    });
    if (!panel.ok) {
      return panel;
    }
    return { ok: true, meta: panel.meta, intro: "" };
  }

  const { data: org } = await supabase
    .from("organizations")
    .select("ai_model")
    .eq("id", membership.organizationId)
    .maybeSingle();

  const contextResult = await buildContactEmailContext({
    supabase,
    organizationId: membership.organizationId,
    userId: user.id,
    contactId: input.contactId,
    schemas: access.context.allSchemas,
    capabilities: access.context.capabilities,
    sourceRecord: input.sourceRecord,
    locale,
    instructions: input.instructions,
    driveConnected: await isWorkspaceGoogleDriveConnected(membership.organizationId),
  });
  if (!contextResult.ok) {
    return { ok: false, error: contextResult.error };
  }

  const draftResult = await generateEmailDraft({
    organizationId: membership.organizationId,
    context: contextResult.context,
    instructions: input.instructions,
    locale,
    pilotModel: org?.ai_model ?? null,
  });
  if (!draftResult.ok) {
    return { ok: false, error: draftResult.error };
  }

  const cc = await loadCcContacts({
    organizationId: membership.organizationId,
    supabase,
    contactsSchema,
    ccContactIds: input.ccContactIds ?? [],
  });

  const gmailStatus = await getEffectiveGmailStatus({
    organizationId: membership.organizationId,
    userId: user.id,
  });
  const from = resolveFromSender(gmailStatus);

  const meta: PilotEmailComposeMeta = {
    type: "email_compose",
    status: "draft",
    contactId: contextResult.context.contactId,
    contactName: contextResult.context.contactName,
    toEmail: contextResult.context.contactEmail,
    cc,
    subject: draftResult.draft.subject,
    body: draftResult.draft.body,
    instructions: input.instructions?.trim() || undefined,
    fromEmail: from.fromEmail ?? contextResult.context.gmailAccountEmail,
    fromConnectionId: from.fromConnectionId,
    fromAccounts: from.fromAccounts,
    gmailConnected: contextResult.context.gmailConnected,
    gmailHistoryCount: contextResult.context.gmailHistoryCount,
    sourceRecord: input.sourceRecord,
  };

  const intro =
    locale === "fr"
      ? `Voici un brouillon d'e-mail pour **${meta.contactName}**. Vérifiez et cliquez sur Envoyer.`
      : `Here's a draft email for **${meta.contactName}**. Review and click Send when ready.`;

  return { ok: true, meta, intro };
}

export async function regenerateEmailDraftAction(input: {
  meta: PilotEmailComposeMeta;
  subject?: string;
  body?: string;
  instructions?: string;
  contactId?: string;
  toEmail?: string;
  ccContactIds?: string[];
  regenerate?: "subject" | "body" | "both";
}): Promise<
  | { ok: true; meta: PilotEmailComposeMeta }
  | { ok: false; error: string }
> {
  unstable_noStore();
  const membership = await requireWorkspaceMembership();
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    return { ok: false, error: "Not signed in." };
  }

  const access = await loadPilotAccessContext();
  if (!access.ok) {
    return { ok: false, error: access.error };
  }

  const { data: org } = await supabase
    .from("organizations")
    .select("ai_model")
    .eq("id", membership.organizationId)
    .maybeSingle();

  const locale = await getAppLocale();
  let contactId = (input.contactId ?? input.meta.contactId)?.trim() || "";
  const toEmailOverride =
    input.toEmail?.trim() || input.meta.toEmail?.trim() || undefined;

  if (!contactId && !toEmailOverride && input.meta.contactName?.trim()) {
    const contactsSchema = findContactsSchema(access.context.allSchemas);
    if (contactsSchema) {
      const { searchRecordsAcrossSchemas } = await import(
        "@/lib/operations/pilot-cross-schema-search"
      );
      const search = await searchRecordsAcrossSchemas({
        schemas: [contactsSchema],
        structured: { text_search: input.meta.contactName.trim() },
      });
      if (search.ok && search.meta.records.length === 1) {
        contactId = search.meta.records[0]!.id;
      }
    }
  }

  const contextResult = await buildContactEmailContext({
    supabase,
    organizationId: membership.organizationId,
    userId: user.id,
    contactId,
    schemas: access.context.allSchemas,
    capabilities: access.context.capabilities,
    sourceRecord: input.meta.sourceRecord,
    locale,
    instructions: input.instructions ?? input.meta.instructions,
    driveConnected: await isWorkspaceGoogleDriveConnected(membership.organizationId),
    contactEmailOverride: toEmailOverride,
  });
  if (!contextResult.ok) {
    return { ok: false, error: contextResult.error };
  }

  const draftResult = await generateEmailDraft({
    organizationId: membership.organizationId,
    context: contextResult.context,
    instructions: input.instructions ?? input.meta.instructions,
    locale,
    pilotModel: org?.ai_model ?? null,
    existingSubject: input.subject ?? input.meta.subject,
    existingBody: input.body ?? input.meta.body,
    regenerate: input.regenerate ?? "both",
  });
  if (!draftResult.ok) {
    return { ok: false, error: draftResult.error };
  }

  const contactsSchema = findContactsSchema(access.context.allSchemas);
  const cc =
    contactsSchema && input.ccContactIds
      ? await loadCcContacts({
          organizationId: membership.organizationId,
          supabase,
          contactsSchema,
          ccContactIds: input.ccContactIds,
        })
      : input.meta.cc;

  const gmailStatus = await getEffectiveGmailStatus({
    organizationId: membership.organizationId,
    userId: user.id,
  });
  const from = resolveFromSender(gmailStatus, input.meta.fromConnectionId);

  const meta: PilotEmailComposeMeta = {
    ...input.meta,
    status: "draft",
    contactId,
    contactName: contextResult.context.contactName,
    toEmail: input.toEmail?.trim() || contextResult.context.contactEmail,
    cc,
    subject: draftResult.draft.subject,
    body: draftResult.draft.body,
    instructions: input.instructions ?? input.meta.instructions,
    fromEmail: from.fromEmail ?? contextResult.context.gmailAccountEmail,
    fromConnectionId: from.fromConnectionId,
    fromAccounts: from.fromAccounts,
    gmailConnected: contextResult.context.gmailConnected,
    gmailHistoryCount: contextResult.context.gmailHistoryCount,
  };

  return { ok: true, meta };
}

export async function sendPilotEmailAction(input: {
  meta: PilotEmailComposeMeta;
  subject: string;
  body: string;
  toEmail: string;
  ccEmails?: string[];
  /** When set, reply into an existing Gmail thread (Composio GMAIL_REPLY_TO_THREAD). */
  threadId?: string;
  inReplyToMessageId?: string;
}): Promise<
  | { ok: true; meta: PilotEmailComposeMeta; messageId?: string; threadId?: string }
  | { ok: false; error: string; needsConnect?: boolean; needsScopeUpgrade?: boolean }
> {
  unstable_noStore();
  const membership = await requireWorkspaceMembership();
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    return { ok: false, error: "Not signed in." };
  }

  const to = input.toEmail.trim();
  const subject = input.subject.trim();
  const body = input.body.trim();
  if (!to || !subject || !body) {
    return { ok: false, error: "Recipient, subject, and message are required." };
  }

  const gmailStatus = await getEffectiveGmailStatus({
    organizationId: membership.organizationId,
    userId: user.id,
  });
  const from = resolveFromSender(gmailStatus, input.meta.fromConnectionId);

  const result = await sendUserGmailMessage({
    organizationId: membership.organizationId,
    userId: user.id,
    to,
    cc: input.ccEmails,
    subject,
    body,
    threadId: input.threadId,
    inReplyToMessageId: input.inReplyToMessageId,
    connectionId: from.fromConnectionId ?? undefined,
  });

  if (!result.ok) {
    return {
      ok: false,
      error: result.error,
      needsConnect: result.needsConnect,
      needsScopeUpgrade: result.needsScopeUpgrade,
    };
  }

  const meta: PilotEmailComposeMeta = {
    ...input.meta,
    status: "sent",
    toEmail: to,
    subject,
    body,
    fromEmail: from.fromEmail ?? input.meta.fromEmail,
    fromConnectionId: from.fromConnectionId,
    fromAccounts: from.fromAccounts,
  };

  return {
    ok: true,
    meta,
    messageId: result.messageId,
    threadId: result.threadId,
  };
}

export async function getEmailComposeGmailStatusAction(): Promise<{
  gmailConnected: boolean;
  googleAccountEmail: string | null;
  hasGmailScope: boolean;
  fromAccounts: PilotEmailComposeFromAccount[];
  primaryConnectionId: string | null;
}> {
  unstable_noStore();
  const membership = await requireWorkspaceMembership();
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    return {
      gmailConnected: false,
      googleAccountEmail: null,
      hasGmailScope: false,
      fromAccounts: [],
      primaryConnectionId: null,
    };
  }

  const status = await getEffectiveGmailStatus({
    organizationId: membership.organizationId,
    userId: user.id,
  });
  return {
    gmailConnected: status.gmailConnected,
    googleAccountEmail: status.googleAccountEmail,
    hasGmailScope: status.gmailSendAvailable,
    fromAccounts: status.fromAccounts,
    primaryConnectionId: status.primaryConnectionId,
  };
}
