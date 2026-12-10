import type { SupabaseClient } from "@supabase/supabase-js";

import type { AppLocale } from "@/i18n/config";
import {
  buildGmailSearchQueryForContact,
  extractEmailAddress,
} from "@/lib/ai/gmail-contact-search";
import { listUserGmailMessages } from "@/lib/integrations/google/google-gmail-client";
import { searchWorkspaceGoogleDrive } from "@/lib/integrations/google/google-drive-client";
import { getWorkspaceGoogleConnectionStatus } from "@/lib/integrations/google/workspace-google-connection";
import { getUserGoogleCalendarConnectionStatus } from "@/lib/integrations/google/user-calendar-connection";
import { lookupDisplayKey } from "@/lib/operations/record-display";
import { formatRecordsSnapshotForSummary } from "@/lib/operations/pilot-related-records-summary";
import { retrieveKnowledgeChunks } from "@/lib/pilot/knowledge/retrieve";
import { DRIVE_RAG_CHUNK_LIMIT } from "@/lib/pilot/knowledge/drive-sync-config";
import { CONTACT_EMAIL_FIELD_API, CONTACTS_OBJECT_NAME } from "@/lib/workspace/contacts-schema";
import type { CustomObjectSchemaListItem } from "@/lib/workspace/custom-object-schemas";
import { getPilotRecord, type PilotRecordListItem } from "@/lib/workspace/pilot-records";
import {
  getReverseLookupRelations,
  listRelatedRecords,
} from "@/lib/workspace/related-records";
import { createServiceRoleClient } from "@/lib/supabase/service-role";
import { isAiFieldType } from "@/lib/workspace/ai-field";
import { fetchCompanyWebsiteContext } from "@/lib/ai/fetch-company-website-context";
import { buildRecordAttachmentAiContext } from "@/lib/ai/record-attachment-ai-context";
import { buildRecordNoteAiContext } from "@/lib/ai/record-note-ai-context";

const RELATED_CAP = 8;
const GMAIL_CAP = 6;

export type RecordAiContext = {
  schemaName: string;
  recordId: string;
  recordName: string;
  createdAt: string;
  updatedAt: string;
  crmPrompt: string;
  dateSignals: string[];
  drivePrompt: string;
  gmailSharedPrompt: string;
  gmailActorPrompt: string;
  registryPrompt: string;
  websitePrompt: string;
  attachmentsPrompt: string;
  attachmentCount: number;
  notesPrompt: string;
  noteCount: number;
  hasDriveSignal: boolean;
  hasGmailSignal: boolean;
  hasWebsiteSignal: boolean;
  hasAttachmentSignal: boolean;
  hasReadableAttachmentSignal: boolean;
  relatedRecordCount: number;
};

function customDataToStrings(record: PilotRecordListItem): Record<string, string> {
  const out: Record<string, string> = {};
  for (const [key, value] of Object.entries(record.customData)) {
    if (value === undefined || value === null) continue;
    out[key] = String(value);
  }
  return out;
}

function formatFieldLines(
  schema: CustomObjectSchemaListItem,
  record: PilotRecordListItem,
): string[] {
  const values = customDataToStrings(record);
  const lines: string[] = [];
  for (const field of schema.fields) {
    if (isAiFieldType(field.type)) continue;
    if (field.apiName.endsWith("__display") || field.apiName.endsWith("__schema_id")) {
      continue;
    }
    let value = values[field.apiName];
    if (field.type === "lookup") {
      value = values[lookupDisplayKey(field.apiName)] ?? value;
    }
    if (!value?.trim()) continue;
    lines.push(`${field.name}=${value.trim()}`);
  }
  return lines;
}

function daysBetween(fromIso: string, toDate = new Date()): number | null {
  const from = Date.parse(fromIso);
  if (!Number.isFinite(from)) return null;
  return Math.max(0, Math.floor((toDate.getTime() - from) / (1000 * 60 * 60 * 24)));
}

function buildDateSignals(
  schema: CustomObjectSchemaListItem,
  record: PilotRecordListItem,
): string[] {
  const values = customDataToStrings(record);
  const signals: string[] = [];
  const createdDays = record.createdAt ? daysBetween(record.createdAt) : null;
  const updatedDays = record.updatedAt ? daysBetween(record.updatedAt) : null;
  if (createdDays != null && record.createdAt) {
    signals.push(`Record created ${createdDays} day(s) ago (${record.createdAt.slice(0, 10)})`);
  }
  if (updatedDays != null && record.updatedAt) {
    signals.push(`Record last updated ${updatedDays} day(s) ago (${record.updatedAt.slice(0, 10)})`);
  }

  for (const apiName of ["lifecycle_stage", "stage", "close_date"]) {
    const field = schema.fields.find((item) => item.apiName === apiName);
    const value = values[apiName]?.trim();
    if (!field || !value) continue;
    signals.push(`${field.name}=${value}`);
  }

  return signals;
}

async function loadRelatedSections(input: {
  supabase: SupabaseClient;
  organizationId: string;
  schema: CustomObjectSchemaListItem;
  record: PilotRecordListItem;
  schemas: CustomObjectSchemaListItem[];
}): Promise<{ sections: string[]; relatedCount: number }> {
  const sections: string[] = [];
  let relatedCount = 0;
  const relations = getReverseLookupRelations(input.schema, input.schemas);

  for (const relation of relations) {
    const childSchema = input.schemas.find((item) => item.id === relation.childSchemaId);
    if (!childSchema) continue;

    const related = await listRelatedRecords(input.supabase, {
      organizationId: input.organizationId,
      parentRecordId: input.record.id,
      childSchema,
      fieldApiName: relation.fieldApiName,
      limit: RELATED_CAP,
    });
    if (!related.ok || related.records.length === 0) continue;

    relatedCount += related.records.length;
    const entries = related.records.map((item) => ({
      id: item.id,
      name: item.name,
      schemaId: childSchema.id,
      schemaName: childSchema.name,
      customData: customDataToStrings(item),
      updatedAt: item.updatedAt,
    }));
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
      RELATED_CAP,
    );
    sections.push(`### ${childSchema.name}\n${snapshot}`);
  }

  for (const field of input.schema.fields) {
    if (field.type !== "lookup" || !field.lookup) continue;
    const targetSchema = input.schemas.find((item) => item.id === field.lookup!.targetSchemaId);
    const targetId = input.record.customData[field.apiName];
    if (!targetSchema || typeof targetId !== "string" || !targetId.trim()) continue;

    const loaded = await getPilotRecord(input.supabase, {
      organizationId: input.organizationId,
      schema: targetSchema,
      recordId: targetId.trim(),
    });
    if (!loaded.ok) continue;

    relatedCount += 1;
    const lines = formatFieldLines(targetSchema, loaded.record);
    sections.push(
      `### ${targetSchema.name} (${field.name})\n${loaded.record.name}: ${lines.join("; ")}`,
    );
  }

  return { sections, relatedCount };
}

async function collectContactEmails(input: {
  supabase: SupabaseClient;
  organizationId: string;
  schema: CustomObjectSchemaListItem;
  record: PilotRecordListItem;
  schemas: CustomObjectSchemaListItem[];
}): Promise<string[]> {
  const emails = new Set<string>();
  const values = customDataToStrings(input.record);

  if (input.schema.name === CONTACTS_OBJECT_NAME || input.schema.apiName === "contacts") {
    const email = values[CONTACT_EMAIL_FIELD_API]?.trim();
    if (email) emails.add(extractEmailAddress(email));
  }

  for (const field of input.schema.fields) {
    if (field.type !== "lookup" || !field.lookup) continue;
    const targetSchema = input.schemas.find((item) => item.id === field.lookup!.targetSchemaId);
    const targetId = input.record.customData[field.apiName];
    if (!targetSchema || typeof targetId !== "string" || !targetId.trim()) continue;

    const loaded = await getPilotRecord(input.supabase, {
      organizationId: input.organizationId,
      schema: targetSchema,
      recordId: targetId.trim(),
    });
    if (!loaded.ok) continue;

    if (targetSchema.name === CONTACTS_OBJECT_NAME || targetSchema.apiName === "contacts") {
      const email = customDataToStrings(loaded.record)[CONTACT_EMAIL_FIELD_API]?.trim();
      if (email) emails.add(extractEmailAddress(email));
    }

    if (targetSchema.name === "Companies" || targetSchema.apiName === "companies") {
      const contactsSchema =
        input.schemas.find((item) => item.name === CONTACTS_OBJECT_NAME) ??
        input.schemas.find((item) => item.apiName === "contacts");
      if (contactsSchema) {
        const related = await listRelatedRecords(input.supabase, {
          organizationId: input.organizationId,
          parentRecordId: loaded.record.id,
          childSchema: contactsSchema,
          fieldApiName: "company",
          limit: RELATED_CAP,
        });
        if (related.ok) {
          for (const contact of related.records) {
            const email = customDataToStrings(contact)[CONTACT_EMAIL_FIELD_API]?.trim();
            if (email) emails.add(extractEmailAddress(email));
          }
        }
      }
    }
  }

  const website = values.website?.trim();
  if (website) {
    const domainMatch = website.replace(/^https?:\/\//i, "").split("/")[0];
    if (domainMatch.includes(".")) {
      emails.add(`@${domainMatch}`);
    }
  }

  return [...emails].filter(Boolean);
}

async function formatGmailLines(input: {
  organizationId: string;
  userId: string;
  query: string;
}): Promise<string> {
  const result = await listUserGmailMessages({
    organizationId: input.organizationId,
    userId: input.userId,
    query: input.query,
    maxResults: GMAIL_CAP,
  });
  if (!result.ok || result.messages.length === 0) {
    return "";
  }
  return result.messages
    .map((message) => {
      const parts = [
        message.date?.slice(0, 10) ?? "?",
        message.subject || "(No subject)",
        `from: ${message.from}`,
        message.snippet?.trim() ?? "",
      ].filter(Boolean);
      return `- ${parts.join(" · ")}`;
    })
    .join("\n");
}

async function buildRegistryPrompt(input: {
  organizationId: string;
  schema: CustomObjectSchemaListItem;
  record: PilotRecordListItem;
}): Promise<string> {
  if (input.schema.name !== "Companies" && input.schema.apiName !== "companies") {
    return "";
  }

  const values = customDataToStrings(input.record);
  const lines: string[] = [];
  for (const key of [
    "siren",
    "siret",
    "legal_form",
    "legal_status",
    "naf_code",
    "registration_date",
    "enrichment_date",
    "bodacc_last_event",
    "bodacc_alert",
  ]) {
    const value = values[key]?.trim();
    if (value) lines.push(`${key}=${value}`);
  }

  const siren = values.siren?.trim();
  if (!siren) return lines.join("\n");

  const service = createServiceRoleClient();
  const { data: events } = await service
    .from("registry_bodacc_events")
    .select("event_date, event_type, summary")
    .eq("organization_id", input.organizationId)
    .eq("siren", siren)
    .order("event_date", { ascending: false })
    .limit(3);

  for (const event of events ?? []) {
    lines.push(
      `BODACC ${event.event_date ?? "?"}: ${event.event_type ?? "event"} — ${event.summary ?? ""}`.trim(),
    );
  }

  return lines.join("\n");
}

function isCompaniesSchema(schema: CustomObjectSchemaListItem): boolean {
  return schema.name === "Companies" || schema.apiName === "companies";
}

async function resolveCompanyWebsiteUrl(input: {
  supabase: SupabaseClient;
  organizationId: string;
  schema: CustomObjectSchemaListItem;
  record: PilotRecordListItem;
  schemas: CustomObjectSchemaListItem[];
}): Promise<string | null> {
  const values = customDataToStrings(input.record);

  if (isCompaniesSchema(input.schema)) {
    return values.website?.trim() || null;
  }

  const companyField = input.schema.fields.find(
    (field) => field.type === "lookup" && field.apiName === "company",
  );
  const companyId = values.company?.trim();
  if (!companyField?.lookup || !companyId) {
    return null;
  }

  const companiesSchema = input.schemas.find((item) => isCompaniesSchema(item));
  if (!companiesSchema) {
    return null;
  }

  const loaded = await getPilotRecord(input.supabase, {
    organizationId: input.organizationId,
    schema: companiesSchema,
    recordId: companyId,
  });
  if (!loaded.ok) {
    return null;
  }

  return customDataToStrings(loaded.record).website?.trim() || null;
}

async function buildWebsitePrompt(input: {
  supabase: SupabaseClient;
  organizationId: string;
  schema: CustomObjectSchemaListItem;
  record: PilotRecordListItem;
  schemas: CustomObjectSchemaListItem[];
}): Promise<{ websitePrompt: string; hasWebsiteSignal: boolean }> {
  try {
    const websiteRaw = await resolveCompanyWebsiteUrl(input);
    if (!websiteRaw) {
      return { websitePrompt: "", hasWebsiteSignal: false };
    }

    const websiteContext = await fetchCompanyWebsiteContext(websiteRaw);
    if (!websiteContext.ok) {
      return { websitePrompt: "", hasWebsiteSignal: false };
    }

    return {
      websitePrompt: websiteContext.prompt,
      hasWebsiteSignal: true,
    };
  } catch (error) {
    console.error("[ai-context] website context unavailable", error);
    return { websitePrompt: "", hasWebsiteSignal: false };
  }
}

export async function buildRecordAiContext(input: {
  supabase: SupabaseClient;
  organizationId: string;
  actorUserId: string | null;
  schema: CustomObjectSchemaListItem;
  recordId: string;
  schemas: CustomObjectSchemaListItem[];
  locale: AppLocale;
  includeActorGmail?: boolean;
  includeWebsite?: boolean;
  includeRegistry?: boolean;
}): Promise<{ ok: true; context: RecordAiContext } | { ok: false; error: string }> {
  const loaded = await getPilotRecord(input.supabase, {
    organizationId: input.organizationId,
    schema: input.schema,
    recordId: input.recordId,
  });
  if (!loaded.ok) {
    return { ok: false, error: loaded.error };
  }

  const record = loaded.record;
  const fieldLines = formatFieldLines(input.schema, record);
  const { sections, relatedCount } = await loadRelatedSections({
    supabase: input.supabase,
    organizationId: input.organizationId,
    schema: input.schema,
    record,
    schemas: input.schemas,
  });

  const crmParts = [
    `${input.schema.name}: ${record.name}`,
    fieldLines.length > 0 ? fieldLines.join("; ") : "(no filled scalar fields)",
    ...sections,
  ];

  const searchPhrases = [record.name.trim()].filter(Boolean);
  const driveStatus = await getWorkspaceGoogleConnectionStatus(input.organizationId);
  let drivePrompt = "";
  let hasDriveSignal = false;

  if (driveStatus.status === "connected") {
    try {
      const query = searchPhrases[0] ?? record.name;
      const [live, rag] = await Promise.all([
        searchWorkspaceGoogleDrive({
          organizationId: input.organizationId,
          query,
          maxResults: 4,
        }),
        retrieveKnowledgeChunks({
          organizationId: input.organizationId,
          query,
          limit: DRIVE_RAG_CHUNK_LIMIT,
          source: "drive",
        }),
      ]);

      const liveLines =
        live.ok && live.files.length > 0
          ? live.files.map((file) => {
              const label = file.webViewLink
                ? `[${file.name}](${file.webViewLink})`
                : file.name;
              const excerpt = file.excerpt?.trim();
              return excerpt ? `- ${label} — ${excerpt}` : `- ${label}`;
            })
          : [];
      const ragLines = rag.map((chunk) => {
        const excerpt = chunk.chunkText.slice(0, 240);
        return excerpt ? `- ${chunk.title} — ${excerpt}` : `- ${chunk.title}`;
      });
      const combined = [...liveLines, ...ragLines];
      if (combined.length > 0) {
        hasDriveSignal = true;
        drivePrompt = combined.join("\n");
      }
    } catch (error) {
      console.error("[ai-context] drive context unavailable", error);
    }
  }

  const contactEmails = await collectContactEmails({
    supabase: input.supabase,
    organizationId: input.organizationId,
    schema: input.schema,
    record,
    schemas: input.schemas,
  });

  let gmailSharedPrompt = "";
  let gmailActorPrompt = "";
  let hasGmailSignal = false;

  const service = createServiceRoleClient();
  const memberIds = new Set<string>();
  if (input.actorUserId) memberIds.add(input.actorUserId);
  const { data: members } = await service
    .from("organization_members")
    .select("user_id")
    .eq("organization_id", input.organizationId)
    .limit(20);
  for (const member of members ?? []) {
    if (member.user_id) memberIds.add(member.user_id);
  }

  for (const email of contactEmails.slice(0, 3)) {
    for (const userId of memberIds) {
      const query =
        email.startsWith("@") && email.length > 1
          ? email
          : buildGmailSearchQueryForContact({ email, name: record.name });
      if (!query) continue;
      const lines = await formatGmailLines({
        organizationId: input.organizationId,
        userId,
        query,
      });
      if (lines) {
        hasGmailSignal = true;
        gmailSharedPrompt = gmailSharedPrompt ? `${gmailSharedPrompt}\n${lines}` : lines;
        break;
      }
    }
    if (gmailSharedPrompt) break;
  }

  if (input.includeActorGmail && input.actorUserId) {
    const calendar = await getUserGoogleCalendarConnectionStatus(
      input.organizationId,
      input.actorUserId,
    );
    if (
      calendar.status === "connected" &&
      calendar.hasGmailReadScope &&
      calendar.googleAccountEmail
    ) {
      const query = contactEmails[0]
        ? buildGmailSearchQueryForContact({
            email: contactEmails[0].startsWith("@") ? undefined : contactEmails[0],
            name: record.name,
          })
        : `"${record.name}"`;
      if (query) {
        const lines = await formatGmailLines({
          organizationId: input.organizationId,
          userId: input.actorUserId,
          query,
        });
        if (lines) {
          hasGmailSignal = true;
          gmailActorPrompt = lines;
        }
      }
    }
  }

  const registryPrompt =
    input.includeRegistry === false
      ? ""
      : await buildRegistryPrompt({
          organizationId: input.organizationId,
          schema: input.schema,
          record,
        });

  const { websitePrompt, hasWebsiteSignal } =
    input.includeWebsite === false
      ? { websitePrompt: "", hasWebsiteSignal: false }
      : await buildWebsitePrompt({
          supabase: input.supabase,
          organizationId: input.organizationId,
          schema: input.schema,
          record,
          schemas: input.schemas,
        });

  const {
    attachmentsPrompt,
    attachmentCount,
    hasAttachmentSignal,
    hasReadableAttachmentSignal,
  } = await buildRecordAttachmentAiContext({
    organizationId: input.organizationId,
    schema: input.schema,
    recordId: input.recordId,
    recordName: record.name,
  });

  const { notesPrompt, noteCount } = await buildRecordNoteAiContext({
    organizationId: input.organizationId,
    schemaId: input.schema.id,
    recordId: input.recordId,
  });

  return {
    ok: true,
    context: {
      schemaName: input.schema.name,
      recordId: input.recordId,
      recordName: record.name,
      createdAt: record.createdAt ?? new Date().toISOString(),
      updatedAt: record.updatedAt ?? new Date().toISOString(),
      crmPrompt: crmParts.join("\n\n"),
      dateSignals: buildDateSignals(input.schema, record),
      drivePrompt,
      gmailSharedPrompt,
      gmailActorPrompt,
      registryPrompt,
      websitePrompt,
      attachmentsPrompt,
      attachmentCount,
      notesPrompt,
      noteCount,
      hasDriveSignal,
      hasGmailSignal,
      hasWebsiteSignal,
      hasAttachmentSignal,
      hasReadableAttachmentSignal,
      relatedRecordCount: relatedCount,
    },
  };
}
