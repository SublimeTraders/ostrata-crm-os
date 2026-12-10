import { generateText } from "ai";

import { recordOrganizationAiUsage, usageFromAiSdkResult } from "@/lib/ai/record-ai-usage";
import { debitOrganizationAiCredits } from "@/lib/ai/ai-credits";
import { formatPilotAiError } from "@/lib/ai/format-pilot-ai-error";
import { hasPilotAiConfigured } from "@/lib/ai/model-router";
import { resolvePresetLanguageModel } from "@/lib/ai/resolve-preset-model";
import { PILOT_FR_RESPONSE_INSTRUCTION } from "@/lib/ai/build-pilot-system-prompt";
import {
  pilotAttachmentAiNotConfigured,
  pilotAttachmentRecordMissing,
  pilotAttachmentSummaryFailed,
  pilotCouldntInitializeAi,
} from "@/lib/ai/pilot-ui-messages";
import type { AppLocale } from "@/i18n/config";
import { assertCanViewSchema } from "@/lib/operations/member-record-permissions";
import type { PilotHandlerResult } from "@/lib/operations/pilot-message-handler";
import type { ThreadRecordContext } from "@/lib/operations/pilot-record-followup";
import { resolveThreadRecordContext } from "@/lib/operations/pilot-record-followup";
import { resolveObjectSchema } from "@/lib/operations/resolve-object-schema";
import {
  detectAttachmentKind,
  isTextExtractableAttachment,
  RECORD_ATTACHMENTS_BUCKET,
  requireRecordAttachmentActor,
  validateAttachmentScope,
} from "@/lib/operations/record-attachments";
import { extractTextFromAttachmentBytes } from "@/lib/operations/extract-attachment-text";
import { createServiceRoleClient } from "@/lib/supabase/service-role";
import type { PilotChatThread } from "@/lib/operations/types";
import type { CustomObjectSchemaListItem } from "@/lib/workspace/custom-object-schemas";
import { getMemberPermissionCapabilities } from "@/lib/workspace/member-permissions";
import { listPilotRecords } from "@/lib/workspace/pilot-records";
import { DEFAULT_PILOT_NAME, normalizePilotName } from "@/lib/workspace/workspace-branding";

// --- Prompt rules (injected into general pilot turns) ---

export const PILOT_ATTACHMENT_RULES = `## Record attachments (files)
- Records can have **file attachments** (PDF, Word, Excel, etc.). These are **not** CRM schema fields and will not appear in the field list above.
- When the prompt includes a **[Relevant record attachments]** section with file excerpts, **answer from that text**. Do not say attachments are missing from the schema.
- If the user asks about attachment content and no excerpts are provided, say you need the record in context (search for it first) or that no readable files were found on the record.
- For a named-record briefing (everything about X / read their notes), mention attachments from the injected excerpts or search result flags — do not claim none without checking.
- Do not call search_records only to claim attachments do not exist — use the injected excerpts or explain that files must be uploaded on the record card.`;

// --- Intent ---

export function isAttachmentContextRequest(message: string): boolean {
  const t = message.trim();
  if (!/\battachments?\b/i.test(t)) {
    return false;
  }
  return (
    /\b(?:context|content|summary|summarize|read|extract|inside|from|about)\b/i.test(t) ||
    /\b(?:what|tell|give|show)\b.+\battachments?\b/i.test(t) ||
    /\battachments?\s+(?:of|for|on)\b/i.test(t)
  );
}

function extractObjectHint(message: string): string | null {
  const match = message.match(
    /\b(company|companies|contact|contacts|deal|deals|account|accounts|contract|contracts|project|projects)\b/i,
  );
  return match?.[1] ?? null;
}

function extractAttachmentTargetHint(message: string): {
  nameHint: string | null;
  objectHint: string | null;
} {
  const patterns = [
    /\battachments?\s+(?:of|for|on)\s+(?:the\s+)?(.+?)(?:\s+company|\s+record)?\s*$/i,
    /\b(?:from|in)\s+the\s+attachments?\s+(?:of|for|on)\s+(?:the\s+)?(.+?)(?:\s+company|\s+record)?\s*$/i,
    /\bcontext\s+from\s+(?:the\s+)?attachments?\s+(?:of|for|on)\s+(?:the\s+)?(.+?)\s*$/i,
    /\b(?:read|summarize|summary\s+of)\s+(?:the\s+)?attachments?\s+(?:for|of|on)\s+(?:the\s+)?(.+?)\s*$/i,
  ];

  for (const pattern of patterns) {
    const match = message.match(pattern);
    const raw = match?.[1]?.trim().replace(/\s+/g, " ");
    if (raw && raw.length >= 2 && raw.length <= 120) {
      return { nameHint: raw, objectHint: extractObjectHint(message) };
    }
  }

  return { nameHint: null, objectHint: extractObjectHint(message) };
}

// --- Record resolution ---

export type AttachmentRecordTarget = {
  schema: CustomObjectSchemaListItem;
  records: Array<{ id: string; name: string }>;
};

function companyLikeSchemas(schemas: CustomObjectSchemaListItem[]): CustomObjectSchemaListItem[] {
  return schemas.filter(
    (schema) =>
      schema.attachmentsEnabled !== false &&
      /\b(company|companies|account|organization)\b/i.test(schema.name),
  );
}

function schemasForObjectHint(
  schemas: CustomObjectSchemaListItem[],
  objectHint: string | null,
): CustomObjectSchemaListItem[] {
  if (!objectHint) {
    return companyLikeSchemas(schemas);
  }
  const resolved = resolveObjectSchema(schemas, objectHint);
  if ("error" in resolved) {
    return companyLikeSchemas(schemas);
  }
  if (resolved.schema.attachmentsEnabled === false) {
    return [];
  }
  return [resolved.schema];
}

function pickRecordFromContext(
  userText: string,
  recordContext: ThreadRecordContext,
): AttachmentRecordTarget {
  const { schema, records } = recordContext;
  if (records.length === 1) {
    return {
      schema,
      records: [{ id: records[0]!.id, name: records[0]!.name }],
    };
  }

  const hint = extractAttachmentTargetHint(userText).nameHint;
  if (hint) {
    const needle = hint.toLowerCase();
    const hit = records.find((record) => record.name.toLowerCase().includes(needle));
    if (hit) {
      return { schema, records: [{ id: hit.id, name: hit.name }] };
    }
  }

  return {
    schema,
    records: records.slice(0, 3).map((record) => ({ id: record.id, name: record.name })),
  };
}

export async function resolveAttachmentRecordTargets(input: {
  organizationId: string;
  userText: string;
  schemas: CustomObjectSchemaListItem[];
  recordContext: ThreadRecordContext | null;
}): Promise<AttachmentRecordTarget | null> {
  if (input.recordContext && input.recordContext.records.length > 0) {
    const schema = input.recordContext.schema;
    if (schema.attachmentsEnabled === false) {
      return null;
    }
    return pickRecordFromContext(input.userText, input.recordContext);
  }

  const { nameHint, objectHint } = extractAttachmentTargetHint(input.userText);
  if (!nameHint) {
    return null;
  }

  const candidateSchemas = schemasForObjectHint(input.schemas, objectHint);
  if (candidateSchemas.length === 0) {
    return null;
  }

  const supabase = createServiceRoleClient();
  for (const schema of candidateSchemas) {
    const listResult = await listPilotRecords(supabase, {
      organizationId: input.organizationId,
      schema,
      limit: 5,
      filters: {
        textSearch: {
          label: `named "${nameHint}"`,
          phrases: [nameHint],
          matchScope: "record_name",
        },
      },
    });
    if (!listResult.ok || listResult.records.length === 0) {
      continue;
    }

    return {
      schema,
      records: listResult.records
        .slice(0, 3)
        .map((record) => ({ id: record.id, name: record.name })),
    };
  }

  return null;
}

// --- Permission-aware read + context for the model ---

type AttachmentRow = {
  id: string;
  file_name: string;
  mime_type: string;
  storage_path: string;
  record_id: string;
};

export type PilotAttachmentReadResult =
  | { ok: true; context: string; fileNames: string[] }
  | {
      ok: false;
      error: string;
      reason: "auth" | "permission" | "disabled" | "not_found" | "no_files" | "unreadable";
      fileNames?: string[];
    };

function scoreAttachmentRelevance(input: {
  queryText: string;
  fileName: string;
  extractedText: string;
}): number {
  const queryTerms = input.queryText
    .toLowerCase()
    .split(/\W+/)
    .filter((term) => term.length >= 3);
  if (queryTerms.length === 0) return 1;
  const haystack = `${input.fileName}\n${input.extractedText}`.toLowerCase();
  let score = 0;
  for (const term of queryTerms) {
    if (haystack.includes(term)) score += 1;
  }
  return score;
}

export async function readPilotAttachmentContextWithAccess(input: {
  userText: string;
  targets: AttachmentRecordTarget;
  includeAllWhenExplicit?: boolean;
}): Promise<PilotAttachmentReadResult> {
  const actor = await requireRecordAttachmentActor();
  if (!actor) {
    return {
      ok: false,
      reason: "auth",
      error: "You must be signed in to read record attachments.",
    };
  }

  const organizationId = actor.membership.organizationId;
  const { schema, records } = input.targets;

  if (schema.attachmentsEnabled === false) {
    return {
      ok: false,
      reason: "disabled",
      error: `Attachments are disabled for **${schema.name}**.`,
    };
  }

  const capabilities = await getMemberPermissionCapabilities(
    actor.userClient,
    organizationId,
    actor.user.id,
  );
  const schemaDenied = assertCanViewSchema(capabilities, schema.id);
  if (schemaDenied) {
    return {
      ok: false,
      reason: "permission",
      error: schemaDenied,
    };
  }

  for (const record of records) {
    const scope = await validateAttachmentScope(
      actor.service,
      organizationId,
      schema.id,
      record.id,
    );
    if (!scope.ok) {
      const reason =
        scope.error === "Record not found."
          ? "not_found"
          : scope.error.includes("disabled")
            ? "disabled"
            : "permission";
      return { ok: false, reason, error: scope.error };
    }
  }

  const recordIds = records.map((record) => record.id);
  const recordNameById = new Map(records.map((record) => [record.id, record.name]));

  const { data, error } = await actor.service
    .from("record_attachments")
    .select("id,file_name,mime_type,storage_path,record_id")
    .eq("organization_id", organizationId)
    .eq("schema_id", schema.id)
    .in("record_id", recordIds)
    .order("created_at", { ascending: false })
    .limit(12);

  if (error) {
    console.error("[pilot-attachments] list attachments", error);
    return {
      ok: false,
      reason: "permission",
      error: "Could not load attachments for this record.",
    };
  }

  const rows = (data ?? []) as AttachmentRow[];
  if (rows.length === 0) {
    const recordLabel = records.map((record) => record.name).join(", ");
    return {
      ok: false,
      reason: "no_files",
      error: `**${recordLabel}** has no files attached yet. Upload a PDF, Word, or Excel file on the record card under **Attachments**.`,
    };
  }

  const explicit = input.includeAllWhenExplicit ?? isAttachmentContextRequest(input.userText);
  const allFileNames = rows.map((row) => row.file_name);
  const extractableRows = rows.filter((row) =>
    isTextExtractableAttachment(row.file_name, row.mime_type),
  );
  const nonExtractableNames = rows
    .filter((row) => !isTextExtractableAttachment(row.file_name, row.mime_type))
    .map((row) => row.file_name);

  const snippets: Array<{ fileName: string; score: number; text: string; recordName: string }> = [];
  const downloadFailures: string[] = [];
  const extractFailures: string[] = [];

  for (const row of extractableRows) {
    const downloaded = await actor.service.storage
      .from(RECORD_ATTACHMENTS_BUCKET)
      .download(row.storage_path);
    if (downloaded.error || !downloaded.data) {
      console.error("[pilot-attachments] download", row.file_name, downloaded.error);
      downloadFailures.push(row.file_name);
      continue;
    }
    try {
      const bytes = new Uint8Array(await downloaded.data.arrayBuffer());
      const text = (await extractTextFromAttachmentBytes(row.file_name, row.mime_type, bytes)).trim();
      if (!text) {
        extractFailures.push(row.file_name);
        continue;
      }
      snippets.push({
        fileName: row.file_name,
        score: scoreAttachmentRelevance({
          queryText: input.userText,
          fileName: row.file_name,
          extractedText: text,
        }),
        text: text.slice(0, 6000),
        recordName: recordNameById.get(row.record_id) ?? row.record_id,
      });
    } catch (err) {
      console.error("[pilot-attachments] extract", row.file_name, err);
      extractFailures.push(row.file_name);
    }
  }

  if (snippets.length === 0) {
    const recordLabel = records.map((record) => record.name).join(", ");
    const parts: string[] = [
      `**${recordLabel}** has attached file(s) (${allFileNames.join(", ")}) but I could not read text from them.`,
    ];
    if (nonExtractableNames.length > 0) {
      parts.push(
        `These formats are not supported for AI reading yet: ${nonExtractableNames.join(", ")} (images and other types).`,
      );
    }
    if (downloadFailures.length > 0) {
      parts.push(`Could not download: ${downloadFailures.join(", ")}.`);
    }
    if (extractFailures.length > 0) {
      parts.push(`Could not extract text from: ${extractFailures.join(", ")}.`);
    }
    return {
      ok: false,
      reason: "unreadable",
      error: parts.join(" "),
      fileNames: allFileNames,
    };
  }

  const ordered = (explicit
    ? [...snippets].sort((a, b) => b.score - a.score)
    : snippets.filter((item) => item.score > 0).sort((a, b) => b.score - a.score)
  ).slice(0, 3);

  if (ordered.length === 0) {
    return {
      ok: false,
      reason: "unreadable",
      error:
        "Attachments are present but none matched your question. Try asking for a general summary of the attached documents.",
      fileNames: allFileNames,
    };
  }

  const ranked = ordered.map((item) => {
    const kind = detectAttachmentKind("", item.fileName).toUpperCase();
    return `Record: ${item.recordName}\nFile: ${item.fileName} (${kind})\n${item.text}`;
  });

  return {
    ok: true,
    context: `[Relevant record attachments]\n${ranked.join("\n\n---\n\n")}`,
    fileNames: ordered.map((item) => item.fileName),
  };
}

/** Builds attachment excerpts for the model when the user may read those files. */
export async function buildPilotAttachmentContext(input: {
  organizationId: string;
  userText: string;
  targets: AttachmentRecordTarget | null;
  includeAllWhenExplicit?: boolean;
  recordContext?: ThreadRecordContext | null;
  schemas?: CustomObjectSchemaListItem[];
}): Promise<string> {
  const targets =
    input.targets ??
    (input.schemas
      ? await resolveAttachmentRecordTargets({
          organizationId: input.organizationId,
          userText: input.userText,
          schemas: input.schemas,
          recordContext: input.recordContext ?? null,
        })
      : null);

  if (!targets || targets.records.length === 0) {
    return "";
  }

  const result = await readPilotAttachmentContextWithAccess({
    userText: input.userText,
    targets,
    includeAllWhenExplicit:
      input.includeAllWhenExplicit ?? isAttachmentContextRequest(input.userText),
  });

  return result.ok ? result.context : "";
}

// --- Dedicated attachment Q&A turn ---

export async function tryPilotAttachmentTurn(input: {
  userText: string;
  thread: Pick<PilotChatThread, "messages">;
  schemas: CustomObjectSchemaListItem[];
  organizationId: string;
  pilotModel: string | null;
  pilotName?: string;
  locale?: AppLocale;
}): Promise<PilotHandlerResult | null> {
  const locale = input.locale ?? "en";
  const trimmed = input.userText.trim();
  if (!trimmed || !isAttachmentContextRequest(trimmed)) {
    return null;
  }

  if (!hasPilotAiConfigured()) {
    return {
      content: pilotAttachmentAiNotConfigured(locale),
      createDraft: null,
    };
  }

  const recordContext = resolveThreadRecordContext(input.thread, input.schemas);
  const targets = await resolveAttachmentRecordTargets({
    organizationId: input.organizationId,
    userText: trimmed,
    schemas: input.schemas,
    recordContext,
  });

  if (!targets) {
    return {
      content: pilotAttachmentRecordMissing(locale),
      createDraft: null,
    };
  }

  const readResult = await readPilotAttachmentContextWithAccess({
    userText: trimmed,
    targets,
    includeAllWhenExplicit: true,
  });

  const recordLabel = targets.records.map((record) => record.name).join(", ");

  if (!readResult.ok) {
    return {
      content: readResult.error,
      createDraft: null,
    };
  }

  let resolved;
  try {
    resolved = await resolvePresetLanguageModel({
      organizationId: input.organizationId,
      tier: "standard",
      legacyModelId: input.pilotModel,
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : pilotCouldntInitializeAi(locale);
    return { content: message, createDraft: null };
  }
  const model = resolved.model;

  const pilotName = normalizePilotName(input.pilotName ?? DEFAULT_PILOT_NAME);

  const system =
    locale === "fr"
      ? `${PILOT_FR_RESPONSE_INSTRUCTION}

Vous êtes ${pilotName}, assistant CRM. L'utilisateur a posé une question sur les pièces jointes de **${recordLabel}** (${targets.schema.name}).
Il a la permission de lire ces fichiers. Résumez et répondez en utilisant UNIQUEMENT les extraits ci-dessous. Soyez précis et concis. Si les extraits ne contiennent pas l'information, dites-le.`
      : `You are ${pilotName}, a CRM assistant. The user asked about file attachments on **${recordLabel}** (${targets.schema.name}).
They have permission to read these files. Summarize and answer using ONLY the excerpts below. Be specific and concise. If the excerpts do not contain something, say so.`;
  const prompt = `${trimmed}\n\n${readResult.context}`;

  try {
    const result = await generateText({
      model,
      instructions: system,
      prompt,
    });

    await debitOrganizationAiCredits({
      organizationId: input.organizationId,
      callSite: "attachment",
      modelId: resolved.modelId,
      qualityPreset: resolved.preset,
      usage: usageFromAiSdkResult(result),
      promptText: `${system}\n\n${prompt}`,
      completionText: result.text,
    });

    void recordOrganizationAiUsage({
      organizationId: input.organizationId,
      callSite: "attachment",
      usage: usageFromAiSdkResult(result),
      promptText: `${system}\n\n${prompt}`,
      completionText: result.text,
      modelId: resolved.modelId,
      qualityPreset: resolved.preset,
      taskTier: resolved.tier,
    });

    const text = result.text.trim();
    return {
      content:
        text ||
        pilotAttachmentSummaryFailed(
          locale,
          readResult.fileNames.join(", "),
          recordLabel,
        ),
      createDraft: null,
    };
  } catch (err) {
    // A failed summary still burned input tokens — debit the estimate.
    await debitOrganizationAiCredits({
      organizationId: input.organizationId,
      callSite: "attachment",
      modelId: resolved.modelId,
      qualityPreset: resolved.preset,
      promptText: `${system}\n\n${prompt}`,
    });
    return {
      content: formatPilotAiError(err),
      createDraft: null,
    };
  }
}
