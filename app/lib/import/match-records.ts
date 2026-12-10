import type { SupabaseClient } from "@supabase/supabase-js";

import {
  normalizeEmailForMatch,
  normalizeNameForMatch,
  normalizePhoneForMatch,
} from "@/lib/import/normalize-match";
import type { ImportDuplicateMode } from "@/lib/import/types";
import { CONTACT_EMAIL_FIELD_API, CONTACTS_OBJECT_NAME } from "@/lib/workspace/contacts-schema";
import type { CustomObjectSchemaListItem } from "@/lib/workspace/custom-object-schemas";

export type ExistingRecordMatch = {
  id: string;
  name: string;
};

type MatchIndex = {
  byEmail: Map<string, ExistingRecordMatch>;
  byPhone: Map<string, ExistingRecordMatch>;
  byName: Map<string, ExistingRecordMatch>;
};

async function loadMatchIndex(
  supabase: SupabaseClient,
  organizationId: string,
  schema: CustomObjectSchemaListItem,
): Promise<MatchIndex> {
  const { data, error } = await supabase
    .from("custom_records")
    .select("id, name, custom_data")
    .eq("org_id", organizationId)
    .eq("schema_id", schema.id)
    .limit(50000);

  if (error) {
    console.error("[import] load match index", error);
    return { byEmail: new Map(), byPhone: new Map(), byName: new Map() };
  }

  const byEmail = new Map<string, ExistingRecordMatch>();
  const byPhone = new Map<string, ExistingRecordMatch>();
  const byName = new Map<string, ExistingRecordMatch>();

  for (const row of data ?? []) {
    const match: ExistingRecordMatch = {
      id: row.id as string,
      name: (row.name as string) ?? "",
    };
    const customData =
      row.custom_data && typeof row.custom_data === "object"
        ? (row.custom_data as Record<string, unknown>)
        : {};

    const email = customData[CONTACT_EMAIL_FIELD_API];
    if (typeof email === "string" && email.trim()) {
      byEmail.set(normalizeEmailForMatch(email), match);
    }

    const phone = customData.phone;
    if (typeof phone === "string" && phone.trim()) {
      const normalized = normalizePhoneForMatch(phone);
      if (normalized) {
        byPhone.set(normalized, match);
      }
    }

    if (match.name.trim()) {
      byName.set(normalizeNameForMatch(match.name), match);
    }
  }

  return { byEmail, byPhone, byName };
}

export async function findExistingRecordMatch(
  supabase: SupabaseClient,
  input: {
    organizationId: string;
    schema: CustomObjectSchemaListItem;
    values: Record<string, string>;
    index?: MatchIndex;
  },
): Promise<ExistingRecordMatch | null> {
  const index =
    input.index ??
    (await loadMatchIndex(supabase, input.organizationId, input.schema));

  if (input.schema.name === CONTACTS_OBJECT_NAME) {
    const email = input.values[CONTACT_EMAIL_FIELD_API]?.trim();
    if (email) {
      const byEmail = index.byEmail.get(normalizeEmailForMatch(email));
      if (byEmail) {
        return byEmail;
      }
    }

    const phone = input.values.phone?.trim();
    if (phone) {
      const byPhone = index.byPhone.get(normalizePhoneForMatch(phone));
      if (byPhone) {
        return byPhone;
      }
    }

    return null;
  }

  const name = input.values.name?.trim();
  if (name) {
    return index.byName.get(normalizeNameForMatch(name)) ?? null;
  }

  return null;
}

export function resolveDuplicateAction(
  mode: ImportDuplicateMode,
  existing: ExistingRecordMatch | null,
): "create" | "update" | "skip" {
  if (!existing) {
    return "create";
  }
  if (mode === "skip") {
    return "skip";
  }
  if (mode === "update") {
    return "update";
  }
  return "create";
}

export { loadMatchIndex };
