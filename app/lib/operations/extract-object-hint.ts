import { findLeadingObjectHint } from "@/lib/operations/parse-create-command";
import { stripViewCommandNoise } from "@/lib/operations/object-hint-locale";
import { resolveObjectSchema } from "@/lib/operations/resolve-object-schema";
import type { CustomObjectSchemaListItem } from "@/lib/workspace/custom-object-schemas";

export function resolveLongestObjectPrefix(
  remainder: string,
  schemas: CustomObjectSchemaListItem[],
): { objectHint: string; filterText: string } | null {
  const tokens = remainder.split(/\s+/).filter(Boolean);
  if (tokens.length <= 1 || schemas.length === 0) {
    return null;
  }

  for (let prefixLength = tokens.length; prefixLength >= 1; prefixLength -= 1) {
    const hint = tokens.slice(0, prefixLength).join(" ");
    const resolved = resolveObjectSchema(schemas, hint);
    if (!("error" in resolved)) {
      return {
        objectHint: hint,
        filterText: tokens.slice(prefixLength).join(" "),
      };
    }
  }

  return null;
}

function tryExtractObjectHint(
  remainder: string,
  schemas: CustomObjectSchemaListItem[],
): { objectHint: string; filterText: string } | null {
  const candidates = [remainder, stripViewCommandNoise(remainder)].filter(
    (value, index, list) => value && list.indexOf(value) === index,
  );

  for (const candidate of candidates) {
    const leading = findLeadingObjectHint(candidate, schemas);
    if (leading) {
      return {
        objectHint: leading.objectHint,
        filterText: leading.freeText,
      };
    }

    const longest = resolveLongestObjectPrefix(candidate, schemas);
    if (longest) {
      return longest;
    }

    const tokens = candidate.split(/\s+/).filter(Boolean);
    if (tokens.length >= 1) {
      const first = tokens[0]!;
      if (!("error" in resolveObjectSchema(schemas, first))) {
        return {
          objectHint: first,
          filterText: tokens.slice(1).join(" "),
        };
      }
    }
  }

  return null;
}

export function extractObjectHintFromCommandArgs(
  args: string,
  schemas: CustomObjectSchemaListItem[],
): { objectHint: string | null; filterText: string } {
  const trimmed = args.trim();
  if (!trimmed) {
    return { objectHint: null, filterText: "" };
  }

  const extracted = tryExtractObjectHint(trimmed, schemas);
  if (extracted) {
    return extracted;
  }

  return {
    objectHint: trimmed || null,
    filterText: "",
  };
}
