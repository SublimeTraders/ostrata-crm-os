import type { AppLocale } from "@/i18n/config";
import { retrieveEmailComposeReferenceContext } from "@/lib/ai/email-compose-reference-context";
import {
  buildGmailSearchQueryForContact,
  extractEmailAddress,
} from "@/lib/ai/gmail-contact-search";
import {
  getUserGmailMessage,
  listUserGmailMessages,
  type GmailMessageSummary,
} from "@/lib/integrations/google/google-gmail-client";
import { getEffectiveGmailStatus } from "@/lib/integrations/composio/gmail-status";
import { lookupDisplayKey } from "@/lib/operations/record-display";
import {
  formatRecordsSnapshotForSummary,
  summaryFieldsForSchema,
} from "@/lib/operations/pilot-related-records-summary";
import type { PilotRecordListEntry } from "@/lib/operations/types";
import { stripUnreadableCustomData } from "@/lib/workspace/permission-resolution";
import type { CustomObjectSchemaListItem } from "@/lib/workspace/custom-object-schemas";
import {
  CONTACT_EMAIL_FIELD_API,
  CONTACTS_OBJECT_NAME,
} from "@/lib/workspace/contacts-schema";
import type { PilotRecordListItem } from "@/lib/workspace/pilot-records";
import { getPilotRecord } from "@/lib/workspace/pilot-records";
import {
  getReverseLookupRelations,
  listRelatedRecords,
} from "@/lib/workspace/related-records";
import type { PermissionCapabilities } from "@/lib/workspace/permission-profiles";
import { getFieldPermissionsForSchema } from "@/lib/workspace/permission-resolution";
import type { SupabaseClient } from "@supabase/supabase-js";

export type ContactEmailContextSource = {
  schemaId: string;
  recordId: string;
  schemaName: string;
};

export type ContactEmailGmailHistoryItem = {
  date: string;
  subject: string;
  from: string;
  to: string;
  direction: "from_contact" | "to_contact" | "unknown";
  excerpt: string;
};

export type ContactEmailContext = {
  contactId: string;
  contactName: string;
  contactEmail: string;
  crmPrompt: string;
  referencePrompt: string;
  gmailHistory: ContactEmailGmailHistoryItem[];
  gmailHistoryCount: number;
  gmailConnected: boolean;
  gmailReadAvailable: boolean;
  gmailAccountEmail: string | null;
  /** Set when Gmail list/history fetch failed (do not treat as empty history). */
  gmailHistoryError?: string | null;
  gmailNeedsReconnect?: boolean;
};

export type FetchGmailHistoryResult =
  | { ok: true; messages: ContactEmailGmailHistoryItem[] }
  | { ok: false; error: string; needsReconnect?: boolean };

const RELATED_TYPE_CAP = 8;
const GMAIL_LIST_CAP = 15;
const GMAIL_BODY_CAP = 6;
const BODY_TRUNCATE = 800;

function findContactsSchema(schemas: CustomObjectSchemaListItem[]) {
  return (
    schemas.find((s) => s.name === CONTACTS_OBJECT_NAME) ??
    schemas.find((s) => s.apiName === "contacts") ??
    null
  );
}

function recordToListEntry(
  record: PilotRecordListItem,
  schema: CustomObjectSchemaListItem,
): PilotRecordListEntry {
  const customData: Record<string, string> = {};
  for (const [key, value] of Object.entries(record.customData)) {
    if (value === undefined || value === null) continue;
    customData[key] = String(value);
  }
  return {
    id: record.id,
    name: record.name,
    schemaId: schema.id,
    schemaName: schema.name,
    customData,
    updatedAt: record.updatedAt,
  };
}

function formatFieldLines(
  schema: CustomObjectSchemaListItem,
  record: PilotRecordListItem,
  capabilities: PermissionCapabilities,
): string[] {
  const customData: Record<string, string> = {};
  for (const [key, value] of Object.entries(record.customData)) {
    if (value === undefined || value === null) continue;
    customData[key] = String(value);
  }
  const stripped = stripUnreadableCustomData(
    schema.id,
    schema.fields,
    customData,
    capabilities,
  );
  const fieldPerms = getFieldPermissionsForSchema(capabilities, schema.id, schema.fields);
  const lines: string[] = [];
  for (const field of summaryFieldsForSchema(schema)) {
    if (fieldPerms[field.apiName]?.canRead === false) continue;
    let value = stripped[field.apiName];
    if (field.type === "lookup") {
      value =
        (record.customData[lookupDisplayKey(field.apiName)] as string | undefined) ??
        value;
    }
    if (value === undefined || value === null || String(value).trim() === "") continue;
    lines.push(`${field.name}=${String(value).trim()}`);
  }
  return lines;
}

async function gatherRelatedSections(input: {
  supabase: SupabaseClient;
  organizationId: string;
  contactSchema: CustomObjectSchemaListItem;
  contactRecord: PilotRecordListItem;
  schemas: CustomObjectSchemaListItem[];
  capabilities: PermissionCapabilities;
}): Promise<string[]> {
  const sections: string[] = [];
  const relations = getReverseLookupRelations(input.contactSchema, input.schemas);

  for (const relation of relations) {
    const childSchema = input.schemas.find((s) => s.id === relation.childSchemaId);
    if (!childSchema) continue;

    const related = await listRelatedRecords(input.supabase, {
      organizationId: input.organizationId,
      parentRecordId: input.contactRecord.id,
      childSchema,
      fieldApiName: relation.fieldApiName,
      limit: RELATED_TYPE_CAP,
    });
    if (!related.ok || related.records.length === 0) continue;

    const entries = related.records.map((r) => recordToListEntry(r, childSchema));
    const snapshot = formatRecordsSnapshotForSummary(
      {
        type: "record_list",
        schemaId: childSchema.id,
        schemaName: childSchema.name,
        multiSchema: false,
        totalCount: entries.length,
        hasMore: false,
        fields: [],
        records: entries,
      },
      input.schemas,
      RELATED_TYPE_CAP,
    );
    sections.push(`### ${childSchema.name}\n${snapshot}`);
  }

  const companyField = input.contactSchema.fields.find((f) => f.apiName === "company");
  if (companyField?.lookup?.targetSchemaId) {
    const companySchema = input.schemas.find((s) => s.id === companyField.lookup!.targetSchemaId);
    const companyId = input.contactRecord.customData.company;
    if (companySchema && typeof companyId === "string" && companyId.trim()) {
      const companyResult = await getPilotRecord(input.supabase, {
        organizationId: input.organizationId,
        schema: companySchema,
        recordId: companyId.trim(),
      });
      if (companyResult.ok) {
        const parts = formatFieldLines(companySchema, companyResult.record, input.capabilities);
        sections.unshift(`### ${companySchema.name}\n${companyResult.record.name}: ${parts.join("; ")}`);
      }
    }
  }

  return sections;
}

function truncateBody(text: string): string {
  const trimmed = text.replace(/\s+/g, " ").trim();
  if (trimmed.length <= BODY_TRUNCATE) return trimmed;
  return `${trimmed.slice(0, BODY_TRUNCATE)}…`;
}

function directionFromHeaders(
  message: GmailMessageSummary,
  contactEmail: string,
  userEmail: string | null,
): ContactEmailGmailHistoryItem["direction"] {
  const contactAddr = extractEmailAddress(contactEmail);
  const userAddr = userEmail ? extractEmailAddress(userEmail) : "";
  const fromAddr = extractEmailAddress(message.from);
  const toAddrs = message.to.split(",").map((part) => extractEmailAddress(part));

  if (contactAddr && fromAddr === contactAddr) return "from_contact";
  if (contactAddr && toAddrs.some((addr) => addr === contactAddr)) return "to_contact";
  if (userAddr && fromAddr === userAddr) return "to_contact";
  if (userAddr && toAddrs.some((addr) => addr === userAddr)) return "from_contact";
  return "unknown";
}

export async function fetchGmailHistory(input: {
  organizationId: string;
  userId: string;
  contactEmail: string;
  contactName: string;
  userEmail: string | null;
}): Promise<FetchGmailHistoryResult> {
  const searchEmail = input.contactEmail.trim();
  const query = buildGmailSearchQueryForContact({
    email: searchEmail || undefined,
    name: input.contactName,
  });
  if (!query) return { ok: true, messages: [] };

  const listed = await listUserGmailMessages({
    organizationId: input.organizationId,
    userId: input.userId,
    query,
    maxResults: GMAIL_LIST_CAP,
  });
  if (!listed.ok) {
    console.warn("[contact-email-context] Gmail list failed:", listed.error);
    return {
      ok: false,
      error: listed.error,
      needsReconnect: listed.needsReconnect ?? listed.needsConnect,
    };
  }
  if (listed.messages.length === 0) return { ok: true, messages: [] };

  const seenThreads = new Set<string>();
  const items: ContactEmailGmailHistoryItem[] = [];

  for (const summary of listed.messages) {
    if (items.length >= GMAIL_BODY_CAP) break;
    if (summary.threadId && seenThreads.has(summary.threadId)) continue;
    if (summary.threadId) seenThreads.add(summary.threadId);

    let excerpt = summary.snippet?.trim() ?? "";
    const detail = await getUserGmailMessage({
      organizationId: input.organizationId,
      userId: input.userId,
      messageId: summary.id,
    });
    if (detail.ok && detail.message.bodyText.trim()) {
      excerpt = truncateBody(detail.message.bodyText);
    } else if (excerpt) {
      excerpt = truncateBody(excerpt);
    }

    items.push({
      date: summary.date || "",
      subject: summary.subject || "(No subject)",
      from: summary.from || "",
      to: summary.to || "",
      direction: directionFromHeaders(summary, input.contactEmail, input.userEmail),
      excerpt,
    });
  }

  return { ok: true, messages: items };
}

export function formatContactEmailContextForPrompt(
  context: ContactEmailContext,
  locale: AppLocale,
): string {
  const parts: string[] = [];

  const senderLabel = locale === "fr" ? "## Expéditeur (vous — signez l'e-mail)" : "## Sender (you — sign the email as this person)";
  const recipientLabel =
    locale === "fr" ? "## Destinataire (ne signez pas comme cette personne)" : "## Recipient (do not sign as this person)";

  if (context.gmailAccountEmail) {
    parts.push(senderLabel, context.gmailAccountEmail);
  }

  parts.push(
    recipientLabel,
    `${context.contactName}${context.contactEmail ? ` <${context.contactEmail}>` : ""}`,
    "",
    context.crmPrompt,
  );

  if (context.gmailHistory.length > 0) {
    const header =
      locale === "fr"
        ? "## E-mails antérieurs avec ce contact (Gmail connecté)"
        : "## Prior emails with this contact (connected Gmail)";
    const bullets = context.gmailHistory.map((item) => {
      const dir =
        item.direction === "from_contact"
          ? locale === "fr"
            ? "reçu du contact"
            : "received from contact"
          : item.direction === "to_contact"
            ? locale === "fr"
              ? "envoyé au contact"
              : "sent to contact"
            : locale === "fr"
              ? "direction inconnue"
              : "direction unknown";
      const fromTo =
        locale === "fr"
          ? `De: ${item.from || "?"} | À: ${item.to || "?"}`
          : `From: ${item.from || "?"} | To: ${item.to || "?"}`;
      return `- ${item.date} | ${item.subject} | ${fromTo} | ${dir}${item.excerpt ? ` | ${item.excerpt}` : ""}`;
    });
    parts.push("", header, ...bullets);
  } else if (context.gmailHistoryError) {
    parts.push(
      "",
      locale === "fr"
        ? `## Gmail : historique indisponible — ${context.gmailHistoryError}${
            context.gmailNeedsReconnect
              ? " Reconnectez Gmail dans Espace personnel → Connecter."
              : ""
          }`
        : `## Gmail: history unavailable — ${context.gmailHistoryError}${
            context.gmailNeedsReconnect
              ? " Reconnect Gmail under Personal → Connect."
              : ""
          }`,
    );
  } else if (context.gmailConnected && !context.gmailReadAvailable) {
    parts.push(
      "",
      locale === "fr"
        ? "## Gmail : accès lecture requis pour l'historique (reconnectez avec Gmail complet dans Espace personnel → Connecter)."
        : "## Gmail: read access is required for thread history (reconnect with full Gmail in Personal → Connect).",
    );
  } else if (context.gmailReadAvailable && context.contactEmail) {
    parts.push(
      "",
      locale === "fr"
        ? "## E-mails antérieurs : aucun fil trouvé dans Gmail pour cette adresse."
        : "## Prior emails: no Gmail threads found for this address.",
    );
  }

  if (context.referencePrompt.trim()) {
    parts.push("", context.referencePrompt);
  }

  return parts.join("\n");
}

export async function buildContactEmailContext(input: {
  supabase: SupabaseClient;
  organizationId: string;
  userId: string;
  contactId: string;
  schemas: CustomObjectSchemaListItem[];
  capabilities: PermissionCapabilities;
  sourceRecord?: ContactEmailContextSource;
  locale: AppLocale;
  /** User compose instructions — used for help/Drive reference retrieval. */
  instructions?: string;
  /** Workspace Google Drive connected — enables Drive search for reference context. */
  driveConnected?: boolean;
  /** When CRM email field is empty, use this address for Gmail thread lookup. */
  contactEmailOverride?: string;
}): Promise<
  | { ok: true; context: ContactEmailContext }
  | { ok: false; error: string }
> {
  const contactsSchema = findContactsSchema(input.schemas);
  if (!contactsSchema) {
    return { ok: false, error: "Contacts object is not available in this workspace." };
  }

  const contactId = input.contactId?.trim() ?? "";
  const emailOverride = input.contactEmailOverride?.trim() || "";
  const gmailStatus = await getEffectiveGmailStatus({
    organizationId: input.organizationId,
    userId: input.userId,
  });
  const gmailConnected = gmailStatus.gmailConnected;
  const gmailReadAvailable = gmailStatus.gmailReadAvailable;

  let contact: PilotRecordListItem | null = null;
  if (contactId) {
    const contactResult = await getPilotRecord(input.supabase, {
      organizationId: input.organizationId,
      schema: contactsSchema,
      recordId: contactId,
    });
    if (!contactResult.ok) {
      if (!emailOverride) {
        return { ok: false, error: contactResult.error };
      }
    } else {
      contact = contactResult.record;
    }
  } else if (!emailOverride) {
    return { ok: false, error: "Contact is required to draft this email." };
  }

  const fieldPerms = getFieldPermissionsForSchema(
    input.capabilities,
    contactsSchema.id,
    contactsSchema.fields,
  );
  const canReadEmail = fieldPerms[CONTACT_EMAIL_FIELD_API]?.canRead !== false;
  const rawEmail =
    contact && canReadEmail
      ? String(contact.customData[CONTACT_EMAIL_FIELD_API] ?? "").trim()
      : "";
  const contactEmail = rawEmail || emailOverride;
  const contactName = contact?.name || contactEmail || "Contact";

  const contactLines = contact
    ? formatFieldLines(contactsSchema, contact, input.capabilities)
    : [];
  const relatedSections = contact
    ? await gatherRelatedSections({
        supabase: input.supabase,
        organizationId: input.organizationId,
        contactSchema: contactsSchema,
        contactRecord: contact,
        schemas: input.schemas,
        capabilities: input.capabilities,
      })
    : [];

  const crmParts: string[] = [
    input.locale === "fr" ? "## Contact" : "## Contact",
    `${contactName}${contactEmail ? ` <${contactEmail}>` : ""}`,
    contactLines.length ? contactLines.join("; ") : "",
  ];

  if (input.sourceRecord) {
    crmParts.push(
      input.locale === "fr" ? `\n## Contexte source` : `\n## Source context`,
      `${input.sourceRecord.schemaName} (${input.sourceRecord.recordId})`,
    );
  }

  for (const section of relatedSections) {
    crmParts.push("", section);
  }

  const referencePrompt = await retrieveEmailComposeReferenceContext({
    organizationId: input.organizationId,
    locale: input.locale,
    instructions: input.instructions,
    contactName,
    sourceRecord: input.sourceRecord,
    driveConnected: input.driveConnected,
  });

  let gmailHistory: ContactEmailGmailHistoryItem[] = [];
  let gmailHistoryError: string | null = null;
  let gmailNeedsReconnect = false;
  if (gmailReadAvailable) {
    try {
      const historyResult = await fetchGmailHistory({
        organizationId: input.organizationId,
        userId: input.userId,
        contactEmail,
        contactName,
        userEmail: gmailStatus.googleAccountEmail,
      });
      if (historyResult.ok) {
        gmailHistory = historyResult.messages;
      } else {
        gmailHistoryError = historyResult.error;
        gmailNeedsReconnect = Boolean(historyResult.needsReconnect);
      }
    } catch (err) {
      console.warn("[contact-email-context] Gmail history fetch failed:", err);
      gmailHistoryError =
        err instanceof Error ? err.message : "Gmail history fetch failed.";
      gmailNeedsReconnect = true;
    }
  }

  return {
    ok: true,
    context: {
      contactId: contact?.id ?? "",
      contactName,
      contactEmail,
      crmPrompt: crmParts.filter(Boolean).join("\n"),
      referencePrompt,
      gmailHistory,
      gmailHistoryCount: gmailHistory.length,
      gmailConnected,
      gmailReadAvailable,
      gmailAccountEmail: gmailStatus.googleAccountEmail,
      gmailHistoryError,
      gmailNeedsReconnect,
    },
  };
}
