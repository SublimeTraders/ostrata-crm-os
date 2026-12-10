import {
  extractKeyValuePairs,
  stripKeyValuePairs,
} from "@/lib/operations/field-values";
import { extractObjectHintFromCommandArgs } from "@/lib/operations/extract-object-hint";
import { resolveObjectSchema } from "@/lib/operations/resolve-object-schema";
import type { CustomObjectSchemaListItem } from "@/lib/workspace/custom-object-schemas";

export type ParsedListFindArgs = {
  objectHint: string | null;
  filterText: string;
  /** Raw key:value pairs from the command (e.g. `stage: negotiation`). */
  fieldFilters: Record<string, string>;
};

export type ParseListFindArgsOptions = {
  mode?: "list" | "find";
};

export function parseListFindArgs(
  args: string,
  schemas: CustomObjectSchemaListItem[],
  options?: ParseListFindArgsOptions,
): ParsedListFindArgs {
  const fieldFilters = extractKeyValuePairs(args);
  const remainder = stripKeyValuePairs(args).trim();
  let { objectHint, filterText } = extractObjectHintFromCommandArgs(remainder, schemas);

  if (options?.mode === "find" && objectHint?.trim() && !filterText.trim()) {
    const resolved = resolveObjectSchema(schemas, objectHint.trim());
    if ("error" in resolved) {
      filterText = objectHint.trim();
      objectHint = null;
    }
  }

  return {
    objectHint,
    filterText,
    fieldFilters,
  };
}
