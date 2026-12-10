import type { AppLocale } from "@/i18n/config";
import { lookupDisplayKey } from "@/lib/operations/record-display";
import type { PilotRecordListEntry, PilotRecordListMeta } from "@/lib/operations/types";
import type { CustomObjectSchemaListItem } from "@/lib/workspace/custom-object-schemas";
import type { SchemaFieldDefinition } from "@/lib/workspace/schema-definition";
import {
  getSelectOptionsForField,
  isSelectFieldType,
} from "@/lib/workspace/select-field";

function displayValueForField(
  record: PilotRecordListEntry,
  field: SchemaFieldDefinition,
): string {
  if (field.type === "lookup") {
    const display = record.customData[lookupDisplayKey(field.apiName)];
    if (typeof display === "string" && display.trim()) {
      return display.trim();
    }
  }

  const raw = record.customData[field.apiName];
  if (raw === undefined || raw === null) return "";

  if (isSelectFieldType(field.type)) {
    const str = String(raw).trim();
    const options = getSelectOptionsForField(field);
    const match = options.find(
      (option) =>
        option.apiName === str ||
        option.label.toLowerCase() === str.toLowerCase(),
    );
    return match?.label ?? str.replace(/_/g, " ");
  }

  if (typeof raw === "string") return raw.trim();
  if (typeof raw === "number" || typeof raw === "boolean") {
    return String(raw);
  }

  return "";
}

export function summaryFieldsForSchema(
  schema: CustomObjectSchemaListItem,
): SchemaFieldDefinition[] {
  const priority = [
    "subject",
    "title",
    "status",
    "priority",
    "stage",
    "type",
    "description",
    "company",
    "contact",
  ];
  const picked: SchemaFieldDefinition[] = [];
  const seen = new Set<string>();

  for (const apiName of priority) {
    const field = schema.fields.find((f) => f.apiName === apiName);
    if (field && !seen.has(field.apiName)) {
      picked.push(field);
      seen.add(field.apiName);
    }
  }

  for (const field of schema.fields) {
    if (seen.has(field.apiName)) continue;
    if (field.type === "auto_number" || field.type === "address") continue;
    if (field.type === "ai_long_text" || field.type === "ai_score") continue;
    if (field.apiName.endsWith("__display") || field.apiName.endsWith("__schema_id")) {
      continue;
    }
    picked.push(field);
    seen.add(field.apiName);
    if (picked.length >= 6) break;
  }

  return picked;
}

function formatRecordBullet(
  schema: CustomObjectSchemaListItem,
  record: PilotRecordListEntry,
  locale: AppLocale = "en",
): string {
  const fields = summaryFieldsForSchema(schema);
  const detailParts: string[] = [];

  for (const field of fields) {
    if (field.apiName === "case_number" && record.name?.trim()) {
      continue;
    }
    const value = displayValueForField(record, field);
    if (!value) continue;
    detailParts.push(`**${field.name}**: ${value}`);
  }

  const title =
    record.name?.trim() || (locale === "fr" ? "Sans titre" : "Untitled");
  if (detailParts.length === 0) {
    return `- **${title}**`;
  }
  return `- **${title}** — ${detailParts.join(" · ")}`;
}

export function buildRelatedRecordsSummaryMarkdown(input: {
  childSchema: CustomObjectSchemaListItem;
  records: PilotRecordListEntry[];
  anchorName: string;
  locale?: AppLocale;
}): string {
  const { childSchema, records, anchorName } = input;
  const locale = input.locale ?? "en";
  const typeLabel = childSchema.name.toLowerCase();

  if (records.length === 0) {
    return locale === "fr"
      ? `Aucun **${childSchema.name}** lié à **${anchorName}**.`
      : `No **${childSchema.name}** are linked to **${anchorName}**.`;
  }

  const bullets = records.map((record) =>
    formatRecordBullet(childSchema, record, locale),
  );
  const statusCounts = new Map<string, number>();

  const statusField = childSchema.fields.find((f) => f.apiName === "status");
  if (statusField) {
    for (const record of records) {
      const status = displayValueForField(record, statusField);
      if (status) {
        statusCounts.set(status, (statusCounts.get(status) ?? 0) + 1);
      }
    }
  }

  const statusLine =
    statusCounts.size > 0
      ? locale === "fr"
        ? ` Répartition des statuts : ${[...statusCounts.entries()]
            .map(([label, count]) => `${count} ${label}`)
            .join(", ")}.`
        : ` Status mix: ${[...statusCounts.entries()]
            .map(([label, count]) => `${count} ${label}`)
            .join(", ")}.`
      : "";

  return [
    locale === "fr"
      ? `**${records.length}** ${typeLabel} lié(s) à **${anchorName}**.${statusLine}`
      : `**${records.length}** ${typeLabel} linked to **${anchorName}**.${statusLine}`,
    "",
    ...bullets,
  ].join("\n");
}

/** Plain-text snapshot for an optional AI summarization pass. */
export function formatRecordsSnapshotForSummary(
  meta: PilotRecordListMeta,
  schemas: CustomObjectSchemaListItem[],
  maxRecords = 25,
): string {
  const lines: string[] = [];
  const cap = Math.min(meta.records.length, maxRecords);

  for (let i = 0; i < cap; i++) {
    const record = meta.records[i]!;
    const schema =
      schemas.find((s) => s.id === record.schemaId) ??
      schemas.find((s) => s.name === record.schemaName);
    if (!schema) continue;

    const parts: string[] = [];
    for (const field of summaryFieldsForSchema(schema)) {
      const value = displayValueForField(record, field);
      if (value) parts.push(`${field.name}=${value}`);
    }
    lines.push(`${record.name}: ${parts.join("; ")}`);
  }

  if (meta.records.length > cap) {
    lines.push(`(+${meta.records.length - cap} more not shown)`);
  }

  return lines.join("\n");
}

/** Deterministic multi-object dossier when AI summarization is unavailable. */
export function buildWorkspaceDossierSummaryMarkdown(input: {
  anchorName: string;
  meta: PilotRecordListMeta;
  schemas: CustomObjectSchemaListItem[];
  locale?: AppLocale;
}): string {
  const { anchorName, meta, schemas } = input;
  const locale = input.locale ?? "en";
  const records = meta.records;

  if (records.length === 0) {
    return locale === "fr"
      ? `Rien dans votre espace ne correspond encore à **${anchorName}**.`
      : `Nothing in your workspace matches **${anchorName}** yet.`;
  }

  const byType = new Map<string, PilotRecordListEntry[]>();
  for (const record of records) {
    const key =
      record.schemaName || (locale === "fr" ? "Enregistrements" : "Records");
    const list = byType.get(key) ?? [];
    list.push(record);
    byType.set(key, list);
  }

  const intro =
    locale === "fr"
      ? `Voici ce que nous avons sur **${anchorName}** dans votre espace (**${records.length}** enregistrement${records.length === 1 ? "" : "s"}).`
      : `Here is what we have on **${anchorName}** across your workspace (**${records.length}** record${records.length === 1 ? "" : "s"}).`;

  const sections: string[] = [intro, ""];

  for (const [typeName, typeRecords] of byType) {
    const schema =
      schemas.find((s) => s.name === typeName) ??
      schemas.find((s) => s.id === typeRecords[0]?.schemaId);
    if (!schema) continue;

    sections.push(`**${typeName}** (${typeRecords.length})`);
    const cap = Math.min(typeRecords.length, 8);
    for (let i = 0; i < cap; i++) {
      sections.push(formatRecordBullet(schema, typeRecords[i]!, locale));
    }
    if (typeRecords.length > cap) {
      sections.push(
        locale === "fr"
          ? `- +${typeRecords.length - cap} ${typeName.toLowerCase()} de plus dans la liste ci-dessous`
          : `- +${typeRecords.length - cap} more ${typeName.toLowerCase()} in the list below`,
      );
    }
    sections.push("");
  }

  return sections.join("\n").trim();
}
