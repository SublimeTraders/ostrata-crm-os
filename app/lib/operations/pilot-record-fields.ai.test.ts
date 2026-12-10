import { describe, expect, it } from "vitest";

import { canEditPilotRecordField } from "@/lib/operations/pilot-record-fields";
import type { PilotRecordListField, PilotRecordPermissions } from "@/lib/operations/types";

describe("canEditPilotRecordField AI fields", () => {
  const permissions: PilotRecordPermissions = {
    canCreate: true,
    canUpdate: true,
    canDelete: true,
    bySchemaId: {
      "schema-1": { canView: true, canCreate: true, canUpdate: true, canDelete: true },
    },
    fieldsBySchemaId: {},
  };

  it("disallows editing AI fields", () => {
    const field: PilotRecordListField = {
      apiName: "ai_score",
      name: "AI Score",
      type: "ai_score",
      required: false,
      createdBy: "system",
    };

    expect(canEditPilotRecordField(field, permissions, "schema-1", "Contacts")).toBe(false);
  });
});
