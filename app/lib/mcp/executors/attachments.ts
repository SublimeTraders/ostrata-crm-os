import { randomUUID } from "node:crypto";

import {
  canUpdateRecord,
  canViewSchema,
} from "@/lib/api/api-permissions";
import { resolveObjectByApiName } from "@/lib/api/resolve-object-by-api-name";
import {
  RECORD_ATTACHMENTS_BUCKET,
  RECORD_ATTACHMENT_MAX_BYTES,
  buildRecordAttachmentStoragePath,
  detectAttachmentKind,
  validateAttachmentScope,
  type RecordAttachmentItem,
} from "@/lib/operations/record-attachments";
import { getMcpExecutorContext } from "@/lib/mcp/context";
import { mcpErrorResult, mcpTextResult } from "@/lib/mcp/helpers";

function mapAttachmentRow(row: {
  id: string;
  organization_id: string;
  schema_id: string;
  record_id: string;
  file_name: string;
  mime_type: string;
  size_bytes: number;
  storage_path: string;
  uploaded_by: string;
  created_at: string;
}): RecordAttachmentItem {
  return {
    id: row.id,
    organizationId: row.organization_id,
    schemaId: row.schema_id,
    recordId: row.record_id,
    fileName: row.file_name,
    mimeType: row.mime_type,
    sizeBytes: row.size_bytes,
    storagePath: row.storage_path,
    uploadedBy: row.uploaded_by,
    createdAt: row.created_at,
    kind: detectAttachmentKind(row.mime_type, row.file_name),
  };
}

export async function mcpListAttachments(objectApiName: string, recordId: string) {
  const ctx = getMcpExecutorContext();
  const resolved = await resolveObjectByApiName(ctx.supabase, ctx.orgId, objectApiName);
  if ("error" in resolved) {
    return mcpErrorResult("Object not found.");
  }
  if (!canViewSchema(ctx.capabilities, resolved.schema.id)) {
    return mcpErrorResult("Forbidden.");
  }

  const scope = await validateAttachmentScope(
    ctx.supabase,
    ctx.orgId,
    resolved.schema.id,
    recordId,
  );
  if (!scope.ok) {
    return mcpErrorResult(scope.error);
  }

  const { data, error } = await ctx.supabase
    .from("record_attachments")
    .select("*")
    .eq("organization_id", ctx.orgId)
    .eq("schema_id", resolved.schema.id)
    .eq("record_id", recordId)
    .order("created_at", { ascending: false });

  if (error) {
    return mcpErrorResult("Could not load attachments.");
  }

  return mcpTextResult({
    attachments: (data ?? []).map((row) => mapAttachmentRow(row as Parameters<typeof mapAttachmentRow>[0])),
  });
}

export async function mcpUploadAttachment(input: {
  objectApiName: string;
  recordId: string;
  fileName: string;
  mimeType?: string;
  contentBase64: string;
}) {
  const ctx = getMcpExecutorContext();
  const resolved = await resolveObjectByApiName(ctx.supabase, ctx.orgId, input.objectApiName);
  if ("error" in resolved) {
    return mcpErrorResult("Object not found.");
  }
  if (!canUpdateRecord(ctx.capabilities, resolved.schema.id)) {
    return mcpErrorResult("You do not have permission to upload attachments on this object.");
  }

  const scope = await validateAttachmentScope(
    ctx.supabase,
    ctx.orgId,
    resolved.schema.id,
    input.recordId,
  );
  if (!scope.ok) {
    return mcpErrorResult(scope.error);
  }

  let bytes: Buffer;
  try {
    bytes = Buffer.from(input.contentBase64, "base64");
  } catch {
    return mcpErrorResult("Invalid base64 content.");
  }

  if (bytes.length <= 0) {
    return mcpErrorResult("Empty file content.");
  }
  if (bytes.length > RECORD_ATTACHMENT_MAX_BYTES) {
    return mcpErrorResult("File exceeds 10MB max size.");
  }

  const attachmentId = randomUUID();
  const storagePath = buildRecordAttachmentStoragePath({
    organizationId: ctx.orgId,
    schemaId: resolved.schema.id,
    recordId: input.recordId,
    attachmentId,
    fileName: input.fileName,
  });
  const mimeType = input.mimeType?.trim() || "application/octet-stream";

  const uploaded = await ctx.supabase.storage
    .from(RECORD_ATTACHMENTS_BUCKET)
    .upload(storagePath, bytes, { contentType: mimeType, upsert: false });

  if (uploaded.error) {
    return mcpErrorResult("Could not upload file.");
  }

  const { data, error } = await ctx.supabase
    .from("record_attachments")
    .insert({
      id: attachmentId,
      organization_id: ctx.orgId,
      schema_id: resolved.schema.id,
      record_id: input.recordId,
      file_name: input.fileName,
      mime_type: mimeType,
      size_bytes: bytes.length,
      storage_path: storagePath,
      uploaded_by: ctx.userId,
    })
    .select("*")
    .single();

  if (error || !data) {
    return mcpErrorResult("Could not save attachment metadata.");
  }

  return mcpTextResult({
    attachment: mapAttachmentRow(data as Parameters<typeof mapAttachmentRow>[0]),
  });
}

export async function mcpDeleteAttachment(attachmentId: string) {
  const ctx = getMcpExecutorContext();

  const { data: row, error: fetchError } = await ctx.supabase
    .from("record_attachments")
    .select("*")
    .eq("id", attachmentId)
    .eq("organization_id", ctx.orgId)
    .maybeSingle();

  if (fetchError || !row) {
    return mcpErrorResult("Attachment not found.");
  }

  if (!canUpdateRecord(ctx.capabilities, row.schema_id as string)) {
    return mcpErrorResult("Forbidden.");
  }

  await ctx.supabase.storage
    .from(RECORD_ATTACHMENTS_BUCKET)
    .remove([row.storage_path as string]);

  const { error } = await ctx.supabase
    .from("record_attachments")
    .delete()
    .eq("id", attachmentId)
    .eq("organization_id", ctx.orgId);

  if (error) {
    return mcpErrorResult("Could not delete attachment.");
  }

  return mcpTextResult({ deleted: true, attachmentId });
}
