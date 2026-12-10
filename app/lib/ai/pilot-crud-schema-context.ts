import { formatObjectPlural, formatObjectSingular } from "@/lib/operations/format-object-label";
import { FR_FIELD_LABEL_SYNONYMS } from "@/lib/operations/field-values";
import type { CustomObjectSchemaListItem } from "@/lib/workspace/custom-object-schemas";

/** Compact schema listing for CRUD JSON extraction (no search/filter rules). */
export function buildPilotCrudSchemaContext(
  schemas: CustomObjectSchemaListItem[],
): string {
  if (schemas.length === 0) {
    return "No objects defined.";
  }

  return schemas
    .map((schema) => {
      const frSingular = formatObjectSingular(schema.name, "fr");
      const frPlural = formatObjectPlural(schema.name, "fr");
      const frHint =
        frSingular !== schema.name || frPlural !== schema.name
          ? ` — also known as: ${frSingular}${frPlural !== frSingular ? ` / ${frPlural}` : ""}`
          : "";

      const fieldLines = schema.fields
        .filter(
          (field) =>
            !field.apiName.endsWith("__display") &&
            !field.apiName.endsWith("__schema_id"),
        )
        .map((field) => {
          let hint = "";
          if (field.type === "lookup") {
            hint = " — lookup: value = related record display name";
          } else if (field.type === "email") {
            hint = " — email address";
          } else if (field.type === "date" || field.type === "datetime") {
            hint =
              field.type === "datetime"
                ? " — ISO datetime or natural language (server resolves); filter with lt/gt + YYYY-MM-DD for overdue"
                : " — YYYY-MM-DD";
          } else if (field.type === "currency" || field.type === "number") {
            hint = " — numeric value";
          } else if (field.type === "url") {
            hint = " — URL";
          } else if (/^(web|website|linkedin)$/i.test(field.apiName)) {
            hint = " — URL";
          } else if (field.type === "phone") {
            hint = " — phone number";
          } else if (field.type === "select") {
            hint = " — picklist option label or api value";
          }
          const req = field.required ? " (required)" : "";
          const frLabels = FR_FIELD_LABEL_SYNONYMS[field.apiName];
          const labelHint =
            frLabels && frLabels.length > 0
              ? ` (also: ${frLabels.join(", ")})`
              : "";
          return `    - ${field.name} → apiName: \`${field.apiName}\`${req}${hint}${labelHint}`;
        });

      return [
        `**${schema.name}** (object_name: "${schema.name}"${frHint})`,
        ...fieldLines,
      ].join("\n");
    })
    .join("\n\n");
}
