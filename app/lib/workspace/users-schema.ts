/** Standard Users object — virtual CRM object backed by organization_members. */

export const USERS_OBJECT_API_NAME = "users" as const;
export const USERS_OBJECT_NAME = "Users" as const;

export const OWNER_FIELD_API_NAME = "owner" as const;
export const ASSIGNEE_FIELD_API_NAME = "assignee" as const;
export const SET_REMINDER_FIELD_API_NAME = "set_reminder" as const;
export const REMINDER_AT_FIELD_API_NAME = "reminder_at" as const;
export const REMINDER_SENT_AT_FIELD_API_NAME = "reminder_sent_at" as const;

/** Owner / Assignee always resolve from organization_members, not CRM records. */
export function isMemberAssignmentFieldApiName(apiName: string | null | undefined): boolean {
  const normalized = apiName?.trim().toLowerCase() ?? "";
  return normalized === OWNER_FIELD_API_NAME || normalized === ASSIGNEE_FIELD_API_NAME;
}

/** True when schema is the workspace Users object. */
export function isUsersSchema(schema: {
  apiName?: string | null;
  name?: string | null;
}): boolean {
  const apiName = schema.apiName?.trim().toLowerCase();
  if (apiName === USERS_OBJECT_API_NAME) return true;
  const name = schema.name?.trim().toLowerCase();
  return name === USERS_OBJECT_API_NAME || name === "users";
}

/** Schema ids for the workspace Users object. */
export function usersSchemaIds(
  schemas: Array<{ id: string; apiName?: string | null; name?: string | null }>,
): Set<string> {
  return new Set(schemas.filter((schema) => isUsersSchema(schema)).map((s) => s.id));
}

export function findUsersSchemaId(
  schemas: Array<{ id: string; apiName?: string | null; name?: string | null }>,
): string | null {
  const schema = schemas.find((item) => isUsersSchema(item));
  return schema?.id ?? null;
}

/** Lookup fields whose target is the Users object (store user ids, no object_links). */
export function isUserLookupField(
  field: { type?: string; lookup?: { targetSchemaId?: string } | null },
  usersSchemaId: string | null | undefined,
): boolean {
  if (field.type !== "lookup" || !field.lookup?.targetSchemaId || !usersSchemaId) {
    return false;
  }
  return field.lookup.targetSchemaId === usersSchemaId;
}
