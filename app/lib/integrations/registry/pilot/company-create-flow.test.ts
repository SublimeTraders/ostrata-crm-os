import { describe, expect, it, vi } from "vitest";

import type { CustomObjectSchemaListItem } from "@/lib/workspace/custom-object-schemas";

import {
  buildTelegramCompanyCreateCallbackData,
  isCompaniesObjectName,
  mergeUserFieldsWithRegistryPatch,
  parseCompaniesCreateFromSlash,
  parseTelegramCompanyCreateCallback,
  tryCompanyCreateGateTurn,
} from "./company-create-flow";
import { getWorkspaceRegistrySettings } from "@/lib/integrations/registry/workspace-settings";

const META = {
  createdBy: "system",
  updatedBy: "system",
  createdAt: "2026-01-01T00:00:00.000Z",
  updatedAt: "2026-01-01T00:00:00.000Z",
  maxLength: null,
} as const;

const companiesSchema: CustomObjectSchemaListItem = {
  id: "schema-companies",
  name: "Companies",
  apiName: "companies",
  createdBy: null,
  updatedBy: null,
  createdAt: null,
  updatedAt: null,
  isDefault: true,
  attachmentsEnabled: true,
  fields: [{ name: "Name", apiName: "name", type: "text_short", required: true, ...META }],
};

const contactsSchema: CustomObjectSchemaListItem = {
  id: "schema-contacts",
  name: "Contacts",
  apiName: "contacts",
  createdBy: null,
  updatedBy: null,
  createdAt: null,
  updatedAt: null,
  isDefault: true,
  attachmentsEnabled: false,
  fields: [{ name: "Name", apiName: "name", type: "text_short", required: true, ...META }],
};

const schemas = [companiesSchema, contactsSchema];

vi.mock("@/lib/integrations/registry/workspace-settings", () => ({
  getWorkspaceRegistrySettings: vi.fn(async () => ({
    enabled: true,
    updatedBy: null,
    updatedAt: null,
  })),
}));

vi.mock("@/lib/ai/execute-pilot-tools", () => ({
  executeCreateRecordTool: vi.fn(),
}));

const societesSchema: CustomObjectSchemaListItem = {
  ...companiesSchema,
  id: "schema-societes",
  name: "Sociétés",
};

describe("company-create-flow", () => {
  it("recognizes localized Companies object names", () => {
    expect(isCompaniesObjectName("Sociétés", [societesSchema], "fr")).toBe(true);
    expect(isCompaniesObjectName("Companies", schemas)).toBe(true);
    expect(isCompaniesObjectName("Contacts", schemas)).toBe(false);
  });

  it("gates create with preParsed fields (agent tool / slash path)", async () => {
    const gate = await tryCompanyCreateGateTurn({
      userText: "cree la société tout pour le bateau",
      thread: { messages: [], createDraft: null },
      schemas,
      allSchemas: schemas,
      organizationId: "org-1",
      userId: "user-1",
      pilotModel: null,
      locale: "fr",
      preParsed: {
        companyName: "tout pour le bateau",
        fields: { name: "tout pour le bateau" },
        userMessage: "cree la société tout pour le bateau",
      },
    });

    expect(gate?.meta?.type).toBe("company_create_flow");
    expect(gate?.meta && "step" in gate.meta ? gate.meta.step : null).toBe(
      "mode_choice",
    );
    expect(
      gate?.meta && "parsed" in gate.meta ? gate.meta.parsed.companyName : null,
    ).toBe("tout pour le bateau");
    expect(getWorkspaceRegistrySettings).toHaveBeenCalledWith("org-1");
  });

  it("parses slash create args for company name and fields", () => {
    const parsed = parseCompaniesCreateFromSlash("company Acme SAS website: acme.fr", schemas);
    expect(parsed?.companyName).toBe("Acme SAS");
    expect(parsed?.fields.name).toBe("Acme SAS");
    expect(parsed?.fields.website).toBe("acme.fr");
  });

  it("preserves registry address subfields through merge", () => {
    const merged = mergeUserFieldsWithRegistryPatch(
      { name: "Sublime Traders" },
      {
        name: "SUBLIME TRADERS SAS",
        "address__street": "12 rue de Test",
        "address__postal_code": "75001",
        "address__city": "Paris",
        "address__country": "FR",
      },
    );
    expect(merged["address__street"]).toBe("12 rue de Test");
    expect(merged["address__city"]).toBe("Paris");
  });

  it("merges registry patch with user fields winning on conflict", () => {
    const merged = mergeUserFieldsWithRegistryPatch(
      { name: "User Name", website: "user.example" },
      { name: "Registry Name", siren: "552100554", website: "registry.example" },
    );
    expect(merged.name).toBe("User Name");
    expect(merged.website).toBe("user.example");
    expect(merged.siren).toBe("552100554");
  });

  it("round-trips Telegram callback data for mode and registry selection", () => {
    const requestId = "aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee";
    const std = buildTelegramCompanyCreateCallbackData({
      requestId,
      action: { action: "select_mode", mode: "standard" },
    });
    expect(parseTelegramCompanyCreateCallback(std)).toEqual({
      requestIdShort: "aaaaaaaa",
      action: { action: "select_mode", mode: "standard" },
    });

    const reg = buildTelegramCompanyCreateCallbackData({
      requestId,
      action: { action: "select_registry", siren: "552100554" },
    });
    expect(parseTelegramCompanyCreateCallback(reg)).toEqual({
      requestIdShort: "aaaaaaaa",
      action: { action: "select_registry", siren: "552100554" },
    });
  });
});
