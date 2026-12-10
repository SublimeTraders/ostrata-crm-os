import "server-only";

import {
  detectAttachmentKind,
  isTextExtractableAttachment,
  RECORD_ATTACHMENTS_BUCKET,
} from "@/lib/operations/record-attachments";
import { extractTextFromAttachmentBytes } from "@/lib/operations/extract-attachment-text";
import { createServiceRoleClient } from "@/lib/supabase/service-role";
import type { CustomObjectSchemaListItem } from "@/lib/workspace/custom-object-schemas";

const MAX_ATTACHMENTS_FOR_TEXT = 3;
const MAX_ATTACHMENT_TEXT_CHARS = 4_000;

type AttachmentRow = {
  file_name: string;
  mime_type: string;
  storage_path: string;
};

export type RecordAttachmentAiContext = {
  attachmentCount: number;
  attachmentsPrompt: string;
  hasAttachmentSignal: boolean;
  hasReadableAttachmentSignal: boolean;
};

export async function buildRecordAttachmentAiContext(input: {
  organizationId: string;
  schema: CustomObjectSchemaListItem;
  recordId: string;
  recordName: string;
}): Promise<RecordAttachmentAiContext> {
  const empty: RecordAttachmentAiContext = {
    attachmentCount: 0,
    attachmentsPrompt: "",
    hasAttachmentSignal: false,
    hasReadableAttachmentSignal: false,
  };

  if (input.schema.attachmentsEnabled === false) {
    return empty;
  }

  try {
    const service = createServiceRoleClient();
    const { data, error } = await service
      .from("record_attachments")
      .select("file_name,mime_type,storage_path")
      .eq("organization_id", input.organizationId)
      .eq("schema_id", input.schema.id)
      .eq("record_id", input.recordId)
      .order("created_at", { ascending: false })
      .limit(8);

    if (error) {
      console.error("[ai-context] list record attachments", error);
      return empty;
    }

    const rows = (data ?? []) as AttachmentRow[];
    if (rows.length === 0) {
      return empty;
    }

    const extractableRows = rows.filter((row) =>
      isTextExtractableAttachment(row.file_name, row.mime_type),
    );
    const metadataOnlyRows = rows.filter(
      (row) => !isTextExtractableAttachment(row.file_name, row.mime_type),
    );

    const excerptBlocks: string[] = [];
    for (const row of extractableRows.slice(0, MAX_ATTACHMENTS_FOR_TEXT)) {
      const downloaded = await service.storage
        .from(RECORD_ATTACHMENTS_BUCKET)
        .download(row.storage_path);
      if (downloaded.error || !downloaded.data) {
        console.error("[ai-context] attachment download", row.file_name, downloaded.error);
        continue;
      }

      try {
        const bytes = new Uint8Array(await downloaded.data.arrayBuffer());
        const text = (
          await extractTextFromAttachmentBytes(row.file_name, row.mime_type, bytes)
        ).trim();
        if (!text) {
          continue;
        }

        const kind = detectAttachmentKind(row.mime_type, row.file_name).toUpperCase();
        excerptBlocks.push(
          `File: ${row.file_name} (${kind})\n${text.slice(0, MAX_ATTACHMENT_TEXT_CHARS)}`,
        );
      } catch (extractError) {
        console.error("[ai-context] attachment extract", row.file_name, extractError);
      }
    }

    const lines: string[] = [
      `${rows.length} file(s) attached to ${input.recordName}.`,
    ];

    if (metadataOnlyRows.length > 0) {
      lines.push(
        `Other attached files (metadata only): ${metadataOnlyRows
          .map((row) => {
            const kind = detectAttachmentKind(row.mime_type, row.file_name);
            return `${row.file_name} (${kind})`;
          })
          .join(", ")}`,
      );
    }

    if (excerptBlocks.length > 0) {
      lines.push("", ...excerptBlocks);
    }

    return {
      attachmentCount: rows.length,
      attachmentsPrompt: lines.join("\n"),
      hasAttachmentSignal: true,
      hasReadableAttachmentSignal: excerptBlocks.length > 0,
    };
  } catch (error) {
    console.error("[ai-context] attachment context unavailable", error);
    return empty;
  }
}
