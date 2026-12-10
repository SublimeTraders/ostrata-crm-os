import { describe, expect, it } from "vitest";

import { parseSchemaDefinition } from "@/lib/workspace/schema-definition";
import {
  isMemberAssignmentFieldApiName,
  isUserLookupField,
  isUsersSchema,
  OWNER_FIELD_API_NAME,
  USERS_OBJECT_API_NAME,
} from "@/lib/workspace/users-schema";
import { applyUserLookupValues } from "@/lib/workspace/user-lookup";

describe("users-schema", () => {
  it("detects Users object by apiName", () => {
    expect(isUsersSchema({ apiName: USERS_OBJECT_API_NAME, name: "Users" })).toBe(true);
    expect(isUsersSchema({ apiName: "contacts", name: "Contacts" })).toBe(false);
  });

  it("treats owner and assignee as member assignment fields", () => {
    expect(isMemberAssignmentFieldApiName("assignee")).toBe(true);
    expect(isMemberAssignmentFieldApiName("owner")).toBe(true);
    expect(isMemberAssignmentFieldApiName("company")).toBe(false);
  });

  it("detects user lookup fields by target schema id", () => {
    const usersId = "users-schema-id";
    expect(
      isUserLookupField(
        { type: "lookup", lookup: { targetSchemaId: usersId } },
        usersId,
      ),
    ).toBe(true);
    expect(
      isUserLookupField(
        { type: "lookup", lookup: { targetSchemaId: "other" } },
        usersId,
      ),
    ).toBe(false);
  });

  it("parses Users lookup targets stored in camelCase", () => {
    const parsed = parseSchemaDefinition([
      {
        name: "Assignee",
        api_name: "assignee",
        type: "lookup",
        lookup: { targetSchemaId: "users-schema-id", cardinality: "one" },
        created_by: "system",
        updated_by: "system",
        created_at: "2026-01-01T00:00:00.000Z",
        updated_at: "2026-01-01T00:00:00.000Z",
      },
    ]);
    expect(parsed[0]?.lookup?.targetSchemaId).toBe("users-schema-id");
  });
});

describe("applyUserLookupValues", () => {
  it("stores id, display, and schema id keys", () => {
    const next = applyUserLookupValues({}, OWNER_FIELD_API_NAME, "u1", "Ada Lovelace", "users-1");
    expect(next.owner).toBe("u1");
    expect(next.owner__display).toBe("Ada Lovelace");
    expect(next.owner__schema_id).toBe("users-1");
  });
});
