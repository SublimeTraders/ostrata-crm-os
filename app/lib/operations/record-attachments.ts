import { createClient } from "@/lib/supabase/server";
import { createServiceRoleClient } from "@/lib/supabase/service-role";
import { parseSchemaDefinitionDocument } from "@/lib/workspace/schema-definition-document";
import { requireWorkspaceMembership } from "@/lib/workspace/membership";

export const RECORD_ATTACHMENTS_BUCKET = "record-attachments";
export const RECORD_ATTACHMENT_MAX_BYTES = 10 * 1024 * 1024;

export type RecordAttachmentKind = "image" | "pdf" | "doc" | "xls" | "other";

export type RecordAttachmentItem = {
  id: string;
  organizationId: string;
  schemaId: string;
  recordId: string;
  fileName: string;
  mimeType: string;
  sizeBytes: number;
  storagePath: string;
  uploadedBy: string;
  createdAt: string;
  kind: RecordAttachmentKind;
};

export const TEXT_EXTRACTABLE_MIME_TYPES = new Set<string>([
  "application/pdf",
  "application/msword",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  "application/vnd.ms-excel",
  "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  "text/csv",
]);

export type RecordAttachmentActor = {
  membership: Awaited<ReturnType<typeof requireWorkspaceMembership>>;
  user: { id: string };
  userClient: Awaited<ReturnType<typeof createClient>>;
  service: ReturnType<typeof createServiceRoleClient>;
};

export async function requireRecordAttachmentActor(): Promise<RecordAttachmentActor | null> {
  const membership = await requireWorkspaceMembership();
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user || user.id !== membership.userId) {
    return null;
  }

  return {
    membership,
    user,
    userClient: supabase,
    service: createServiceRoleClient(),
  };
}

export async function validateAttachmentScope(
  supabase: ReturnType<typeof createServiceRoleClient>,
  organizationId: string,
  schemaId: string,
  recordId: string,
): Promise<{ ok: true; attachmentsEnabled: boolean } | { ok: false; error: string }> {
  const [{ data: schema }, { data: record }] = await Promise.all([
    supabase
      .from("custom_object_schemas")
      .select("id,schema_definition")
      .eq("org_id", organizationId)
      .eq("id", schemaId)
      .maybeSingle(),
    supabase
      .from("custom_records")
      .select("id")
      .eq("org_id", organizationId)
      .eq("schema_id", schemaId)
      .eq("id", recordId)
      .maybeSingle(),
  ]);
  if (!schema) return { ok: false, error: "Object type not found." };
  const parsed = parseSchemaDefinitionDocument(schema.schema_definition);
  if (parsed.meta?.attachmentsEnabled === false) {
    return { ok: false, error: "Attachments are disabled for this object." };
  }
  if (!record) return { ok: false, error: "Record not found." };
  return { ok: true, attachmentsEnabled: true };
}

export function sanitizeAttachmentFileName(name: string): string {
  const trimmed = name.trim().replace(/\s+/g, " ");
  const clean = trimmed.replace(/[^a-zA-Z0-9._ -]/g, "_");
  return clean || "file";
}

export function buildRecordAttachmentStoragePath(input: {
  organizationId: string;
  schemaId: string;
  recordId: string;
  attachmentId: string;
  fileName: string;
}): string {
  const safeName = sanitizeAttachmentFileName(input.fileName);
  return `org/${input.organizationId}/schema/${input.schemaId}/record/${input.recordId}/${input.attachmentId}-${safeName}`;
}

export function detectAttachmentKind(mimeType: string, fileName: string): RecordAttachmentKind {
  const lowerMime = mimeType.toLowerCase();
  const lowerName = fileName.toLowerCase();
  if (lowerMime.startsWith("image/")) return "image";
  if (lowerMime === "application/pdf" || lowerName.endsWith(".pdf")) return "pdf";
  if (
    lowerMime.includes("word") ||
    lowerMime === "application/msword" ||
    lowerName.endsWith(".doc") ||
    lowerName.endsWith(".docx")
  ) {
    return "doc";
  }
  if (
    lowerMime.includes("excel") ||
    lowerMime.includes("spreadsheet") ||
    lowerName.endsWith(".xls") ||
    lowerName.endsWith(".xlsx") ||
    lowerName.endsWith(".csv")
  ) {
    return "xls";
  }
  return "other";
}

export function isTextExtractableAttachment(fileName: string, mimeType: string): boolean {
  if (TEXT_EXTRACTABLE_MIME_TYPES.has(mimeType)) {
    return true;
  }
  return /\.(pdf|docx?|xlsx?|xls|csv)$/i.test(fileName);
}
