import { buildSystemField } from "@/lib/workspace/schema-field-builders";
import type { LookupFieldConfig } from "@/lib/workspace/schema-definition";
import {
  OWNER_FIELD_API_NAME,
  USERS_OBJECT_NAME,
} from "@/lib/workspace/users-schema";

/**
 * Baseline fields provisioned on every user-created custom object.
 * Owner is wired with a target schema id once Users is available for the org.
 */
export function buildStandardCustomObjectFields(input?: {
  usersSchemaId?: string | null;
}): ReturnType<typeof buildSystemField>[] {
  const ownerLookup: LookupFieldConfig | undefined = input?.usersSchemaId
    ? { targetSchemaId: input.usersSchemaId, cardinality: "one" }
    : undefined;

  return [
    buildSystemField({
      name: "Name",
      apiName: "name",
      type: "text_short",
      required: true,
    }),
    buildSystemField({
      name: "Owner",
      apiName: OWNER_FIELD_API_NAME,
      type: "lookup",
      required: true,
      lookup: ownerLookup,
    }),
  ];
}

/** @deprecated Prefer {@link buildStandardCustomObjectFields} with Users schema id. */
export const STANDARD_CUSTOM_OBJECT_FIELDS = [
  buildSystemField({
    name: "Name",
    apiName: "name",
    type: "text_short",
    required: true,
  }),
  buildSystemField({
    name: "Owner",
    apiName: OWNER_FIELD_API_NAME,
    type: "lookup",
    required: true,
    lookup: undefined,
  }),
] as const;

export { USERS_OBJECT_NAME };
