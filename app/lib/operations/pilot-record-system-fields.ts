import type { PilotRecordSystemField } from "@/lib/operations/types";
import { formatSchemaDate } from "@/lib/workspace/format-schema-date";
import type { PilotRecordListItem } from "@/lib/workspace/pilot-records";

export type { PilotRecordSystemField };

type RecordAuditSource = Pick<
  PilotRecordListItem,
  "createdAt" | "createdByLabel" | "updatedAt" | "updatedByLabel"
>;

/** Read-only record metadata shown in the collapsed “System” subsection. */
export function buildPilotRecordSystemFields(
  record: RecordAuditSource,
): PilotRecordSystemField[] {
  return [
    { label: "Created", value: formatSchemaDate(record.createdAt) },
    { label: "Created by", value: record.createdByLabel?.trim() || "—" },
    { label: "Last modified", value: formatSchemaDate(record.updatedAt) },
    { label: "Last modified by", value: record.updatedByLabel?.trim() || "—" },
  ];
}
