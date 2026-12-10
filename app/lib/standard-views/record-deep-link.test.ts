import { describe, expect, it } from "vitest";

import {
  buildLookupRecordHref,
  buildRecordSharePath,
  buildRecordShareUrl,
  buildStandardViewRecordPath,
  buildViewIdBySchemaId,
  parseStandardViewRecordDeepLink,
  resolveLinkedRecordOpen,
  resolveOperationsRecordOpen,
} from "@/lib/standard-views/record-deep-link";

describe("record-deep-link", () => {
  it("builds localized standard view record paths", () => {
    expect(buildStandardViewRecordPath("en", "view-1", "rec-1")).toBe(
      "/dashboard/views/standard/view-1?record=rec-1",
    );
    expect(buildStandardViewRecordPath("fr", "view-1", "rec-1")).toBe(
      "/fr/tableau-de-bord/vues/standard/view-1?record=rec-1",
    );
  });

  it("prefers standard view over operations when mapped", () => {
    const map = buildViewIdBySchemaId([
      { id: "v-companies", schemaId: "s-companies" },
    ]);
    expect(
      buildLookupRecordHref({
        locale: "en",
        schemaId: "s-companies",
        recordId: "r1",
        viewIdBySchemaId: map,
      }),
    ).toBe("/dashboard/views/standard/v-companies?record=r1");
  });

  it("falls back to operations when no standard view", () => {
    expect(
      buildLookupRecordHref({
        locale: "en",
        schemaId: "s-other",
        recordId: "r1",
        viewIdBySchemaId: new Map(),
      }),
    ).toBe("/dashboard/operations?schemaId=s-other&recordId=r1");
  });

  it("opens same-object linked records in the current panel", () => {
    expect(
      resolveLinkedRecordOpen({
        targetSchemaId: "s-contacts",
        currentSchemaId: "s-contacts",
        recordId: "r1",
        locale: "en",
        viewIdBySchemaId: new Map([["s-contacts", "v-contacts"]]),
      }),
    ).toEqual({ kind: "same-panel", recordId: "r1" });
  });

  it("navigates for linked records on another object", () => {
    expect(
      resolveLinkedRecordOpen({
        targetSchemaId: "s-companies",
        currentSchemaId: "s-contacts",
        recordId: "r1",
        locale: "en",
        viewIdBySchemaId: new Map([["s-companies", "v-companies"]]),
      }),
    ).toEqual({
      kind: "href",
      href: "/dashboard/views/standard/v-companies?record=r1",
    });
  });

  it("opens Operations Open in a Standard view when pinned", () => {
    expect(
      resolveOperationsRecordOpen({
        schemaId: "s-contacts",
        viewIdBySchemaId: new Map([["s-contacts", "v-contacts"]]),
      }),
    ).toEqual({ kind: "standard-view", viewId: "v-contacts" });
    expect(
      resolveOperationsRecordOpen({
        schemaId: "s-other",
        viewIdBySchemaId: new Map([["s-contacts", "v-contacts"]]),
      }),
    ).toEqual({ kind: "thread" });
  });

  it("buildRecordSharePath delegates to buildLookupRecordHref", () => {
    const map = buildViewIdBySchemaId([{ id: "v-deals", schemaId: "s-deals" }]);
    expect(
      buildRecordSharePath({
        locale: "en",
        schemaId: "s-deals",
        recordId: "rec-42",
        viewIdBySchemaId: map,
      }),
    ).toBe("/dashboard/views/standard/v-deals?record=rec-42");
  });

  it("buildRecordShareUrl prepends origin without trailing slash", () => {
    const map = buildViewIdBySchemaId([{ id: "v-deals", schemaId: "s-deals" }]);
    expect(
      buildRecordShareUrl({
        origin: "https://example.com/",
        locale: "fr",
        schemaId: "s-deals",
        recordId: "rec-42",
        viewIdBySchemaId: map,
      }),
    ).toBe(
      "https://example.com/fr/tableau-de-bord/vues/standard/v-deals?record=rec-42",
    );
  });

  it("parses record query from path or search", () => {
    expect(
      parseStandardViewRecordDeepLink(
        "/dashboard/views/standard/v1?record=abc",
      ),
    ).toEqual({ viewId: "v1", recordId: "abc" });
    expect(parseStandardViewRecordDeepLink("?record=abc")).toEqual({
      viewId: null,
      recordId: "abc",
    });
  });
});
