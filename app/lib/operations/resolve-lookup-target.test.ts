import { describe, expect, it } from "vitest";

import { resolveLookupTargetSchemaId } from "@/lib/operations/resolve-lookup-target";
import type { CustomObjectSchemaListItem } from "@/lib/workspace/custom-object-schemas";

const usersId = "users-schema-id";

const tasksSchema: CustomObjectSchemaListItem = {
  id: "tasks-schema-id",
  name: "Tasks",
  apiName: "tasks",
  createdBy: null,
  updatedBy: null,
  createdAt: null,
  updatedAt: null,
  isDefault: true,
  attachmentsEnabled: false,
  fields: [
    {
      name: "Assignee",
      apiName: "assignee",
      type: "lookup",
      required: true,
      maxLength: null,
      createdBy: "system",
      updatedBy: "system",
      createdAt: "",
      updatedAt: "",
      lookup: { targetSchemaId: usersId, cardinality: "one" },
    },
  ],
};

describe("resolveLookupTargetSchemaId", () => {
  it("keeps a Users lookup target when Users is omitted from object lists", () => {
    expect(
      resolveLookupTargetSchemaId(
        { apiName: "assignee", lookup: { targetSchemaId: usersId, cardinality: "one" } },
        [tasksSchema],
      ),
    ).toBe(usersId);
  });

  it("falls back to a matching field when the lookup target is missing", () => {
    expect(
      resolveLookupTargetSchemaId({ apiName: "assignee" }, [tasksSchema]),
    ).toBe(usersId);
  });
});
