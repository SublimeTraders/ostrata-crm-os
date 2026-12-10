import { toApiName } from "@/lib/workspace/api-name";
import { isAddressFieldType } from "@/lib/workspace/address-field";
import { isCountryFieldType } from "@/lib/workspace/country-field";
import type { CustomObjectSchemaListItem } from "@/lib/workspace/custom-object-schemas";
import type { SchemaFieldDefinition } from "@/lib/workspace/schema-definition";
import {
  getSelectOptionsForField,
  isSelectFieldType,
} from "@/lib/workspace/select-field";

/** Bump when the rendered format changes — the text is cached per schema version. */
export const PILOT_SCHEMA_CONTEXT_FORMAT_VERSION = 2;

/** Rules shared by every object — stated once instead of per field. */
const SEARCH_GUIDE = [
  "Use this schema to choose object_name, filters, and field api names for every CRM tool. Pass the object **name** (or api name) as object_name.",
  "**How to filter**",
  "- Person / company / record name → `text_search` (matches the record **display name** only). It ANDs with field_filters — keep both when the user gives a name and criteria.",
  '- How many / combien → **count_records** with `object_name` (plus filters for criteria) — never put the question in text_search.',
  '- Picklist → `field_filters: [{ field: "<api>", value: "<label or api>" }]`. Never text_search for picklist criteria.',
  '- Date / datetime → operator lt/lte/gt/gte/eq with YYYY-MM-DD you compute from today, or `values: ["<start ISO>", "<end ISO>"]` for a range ("due next week").',
  '- Number / currency → `{ field: "amount", operator: "gt", value: "1000" }` ("over $1000" = gt). Operators: eq, gt, gte, lt, lte.',
  '- Empty / missing → `{ field: "email", operator: "is_empty" }`.',
  "- Lookup → field_filters with the related record's **display name** (e.g. assignee: Bernard).",
  '- Country → only when the user names a real country (e.g. France). Company/person names like "Geox" are text_search.',
  "- Address fields store subfields: street, city, state, postal_code, country.",
  '- Parent has children ("accounts that have contacts") → `has_related: { child_object: "Contacts", exists: true }`.',
  "- Records accept file attachments (not a field) unless the object says attachments: off.",
].join("\n");

const RELATED_RECORDS_GUIDE = [
  "## Record relationships (database)",
  "When the user asks for **related records by name** (e.g. \"contacts for Kellogg's USA\", \"deals for Geox\"):",
  "1. Resolve the **parent** object and find the parent record with `text_search` on the **anchor name only** (e.g. `Kellogg's USA` on Companies) — never search for the phrase \"contacts for …\" as a name.",
  "2. The server returns **child** rows linked through the lookup in the map below. You may omit `object_name` or set it to the **child** type; do not use `field_filters` on the lookup for a bare company/person name.",
  "",
  "When the user filters by **fields on a related object** (e.g. contacts at healthcare companies, companies with contacts in France):",
  "Use `related_filters` — upstream with `via` lookup apiNames for parent-field criteria, downstream (omit `via`) for child-field criteria. See search_records rules §12b.",
  "",
  "When the user asks for **context / a summary / everything about** a person or account (any phrasing — e.g. \"summarize everything we know about TechNova\", \"resume moi tout sur cultiveau\"):",
  "1. **You extract the name.** Search with that name only in `text_search`. Do not fail because the wording was unusual.",
  "2. Then call **get_record_briefing** with the `record_id`. Write the dossier from that JSON (fields, AI insights, notes, Drive, Gmail). Do not stop after search_records or reply with only the search caption.",
  "3. Extra asks (find the website and write it on the company card) stay on this path: update_record / enrich_company after a real URL — never invent one.",
].join("\n");

function buildWorkspaceRelationshipMap(
  schemas: CustomObjectSchemaListItem[],
): string {
  const lines: string[] = [];

  for (const child of schemas) {
    for (const field of child.fields) {
      if (field.type !== "lookup" || !field.lookup?.targetSchemaId) {
        continue;
      }
      const parent = schemas.find(
        (schema) => schema.id === field.lookup?.targetSchemaId,
      );
      if (!parent) continue;
      lines.push(`- ${child.name}.${field.apiName} → ${parent.name}`);
    }
  }

  if (lines.length === 0) {
    return "";
  }

  return [RELATED_RECORDS_GUIDE, "", "Lookups:", ...lines].join("\n");
}

function fieldTypeLabel(field: SchemaFieldDefinition): string {
  if (isSelectFieldType(field.type)) return "picklist";
  if (isCountryFieldType(field.type)) return "country";
  if (isAddressFieldType(field.type)) return "address";
  return field.type;
}

/** `Won`, or `Closed won (closed_won)` when the api name is not derivable from the label. */
function formatOption(option: { label: string; apiName: string }): string {
  return option.apiName === option.label || option.apiName === toApiName(option.label)
    ? option.label
    : `${option.label} (${option.apiName})`;
}

function formatFieldLine(field: SchemaFieldDefinition): string {
  const bits = [field.apiName, fieldTypeLabel(field)];
  if (field.required) bits.push("required");
  let line = `- ${field.name} [${bits.join(", ")}]`;
  if (isSelectFieldType(field.type)) {
    const options = getSelectOptionsForField(field).map(formatOption);
    if (options.length > 0) line += `: ${options.join(" | ")}`;
  }
  return line;
}

export function buildPilotSchemaContext(schemas: CustomObjectSchemaListItem[]): string {
  if (schemas.length === 0) {
    return "No object types are defined in this workspace.";
  }

  const relationshipMap = buildWorkspaceRelationshipMap(schemas);

  const objects = schemas.map((schema) => {
    const header = [
      `### ${schema.name}`,
      `api: ${schema.apiName}`,
      `id: ${schema.id}`,
      ...(schema.attachmentsEnabled === false ? ["attachments: off"] : []),
    ].join(" · ");
    return [header, ...schema.fields.map(formatFieldLine)].join("\n");
  });

  return [SEARCH_GUIDE, relationshipMap, ...objects]
    .filter(Boolean)
    .join("\n\n");
}
