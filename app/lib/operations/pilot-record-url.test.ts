import { describe, expect, it } from "vitest";

import {
  buildPilotRecordOperationsPath,
  parsePilotRecordOperationsDeepLink,
} from "@/lib/operations/pilot-record-url";

describe("buildPilotRecordOperationsPath", () => {
  it("builds French operations deep link with query params", () => {
    expect(
      buildPilotRecordOperationsPath("fr", "schema-id", "record-id"),
    ).toBe("/fr/tableau-de-bord/operations?schemaId=schema-id&recordId=record-id");
  });

  it("builds English operations deep link without locale prefix", () => {
    expect(
      buildPilotRecordOperationsPath("en", "schema-id", "record-id"),
    ).toBe("/dashboard/operations?schemaId=schema-id&recordId=record-id");
  });
});

describe("parsePilotRecordOperationsDeepLink", () => {
  it("parses French and English operations record links", () => {
    expect(
      parsePilotRecordOperationsDeepLink(
        "/fr/tableau-de-bord/operations?schemaId=schema-id&recordId=record-id",
      ),
    ).toEqual({ schemaId: "schema-id", recordId: "record-id" });
    expect(
      parsePilotRecordOperationsDeepLink(
        "/dashboard/operations?schemaId=schema-id&recordId=record-id",
      ),
    ).toEqual({ schemaId: "schema-id", recordId: "record-id" });
  });

  it("returns null for non-operations links", () => {
    expect(parsePilotRecordOperationsDeepLink("/dashboard/settings")).toBeNull();
    expect(parsePilotRecordOperationsDeepLink("/dashboard/operations")).toBeNull();
  });
});
