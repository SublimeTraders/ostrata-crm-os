import { describe, expect, it } from "vitest";

import { parseListFindArgs } from "@/lib/operations/parse-list-find-args";
import {
  parseBareNameSearchPhrase,
  parseNamedInfoLookupPhrase,
} from "@/lib/operations/pilot-name-search-intent";
import { makeTestCustomObjectSchema } from "@/lib/test-fixtures/workspace";

const schemas = [
  makeTestCustomObjectSchema({
    id: "contacts-id",
    name: "Contacts",
    apiName: "contacts",
  }),
  makeTestCustomObjectSchema({
    id: "deals-id",
    name: "Deals",
    apiName: "deals",
  }),
];

describe("parseListFindArgs", () => {
  it("keeps object hints for list mode when token is not a schema", () => {
    const parsed = parseListFindArgs("Andrei", schemas, { mode: "list" });
    expect(parsed.objectHint).toBe("Andrei");
    expect(parsed.filterText).toBe("");
  });

  it("treats unknown tokens as search text in find mode", () => {
    const parsed = parseListFindArgs("Andrei", schemas, { mode: "find" });
    expect(parsed.objectHint).toBeNull();
    expect(parsed.filterText).toBe("Andrei");
  });

  it("still resolves contacts object hint in find mode", () => {
    const parsed = parseListFindArgs("contacts Andrei", schemas, { mode: "find" });
    expect(parsed.objectHint?.toLowerCase()).toBe("contacts");
    expect(parsed.filterText).toBe("Andrei");
  });

  it("parses field filters alongside a name search", () => {
    const parsed = parseListFindArgs("deals stage: negotiation", schemas, { mode: "find" });
    expect(parsed.objectHint?.toLowerCase()).toBe("deals");
    expect(parsed.fieldFilters.stage).toBe("negotiation");
  });
});

describe("parseBareNameSearchPhrase", () => {
  it("accepts bare names that are not object types", () => {
    expect(parseBareNameSearchPhrase("Andrei", schemas)).toBe("Andrei");
    expect(parseBareNameSearchPhrase("find Andrei", schemas)).toBe("Andrei");
  });

  it("rejects object type tokens", () => {
    expect(parseBareNameSearchPhrase("contacts", schemas)).toBeNull();
    expect(parseBareNameSearchPhrase("find contacts", schemas)).toBeNull();
  });
});

describe("parseNamedInfoLookupPhrase", () => {
  it("extracts FR infos-pour name", () => {
    expect(parseNamedInfoLookupPhrase("est ce que j'ai des infos pour Julien?")).toBe(
      "Julien",
    );
    expect(parseNamedInfoLookupPhrase("infos pour Marie")).toBe("Marie");
    expect(parseNamedInfoLookupPhrase("do I have anything on Acme Corp")).toBe("Acme Corp");
    expect(parseNamedInfoLookupPhrase("est-ce que j'ai de l'info pour Julien?")).toBe(
      "Julien",
    );
    expect(parseNamedInfoLookupPhrase("tu as des nouvelles de Julien?")).toBe("Julien");
  });
});
