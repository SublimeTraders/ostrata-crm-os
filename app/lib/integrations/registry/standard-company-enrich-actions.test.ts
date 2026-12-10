import { beforeEach, describe, expect, it, vi } from "vitest";

const enrichCompanyBySiren = vi.fn();
const getPilotRecord = vi.fn();
const assertCanUpdateRecord = vi.fn();
const assertRegistryIntegrationEnabled = vi.fn();
const requireUserRegistryQuota = vi.fn();
const getMemberPermissionCapabilities = vi.fn();
const listCustomObjectSchemas = vi.fn();
const requireWorkspaceMembership = vi.fn();
const createClient = vi.fn();
const getAppLocale = vi.fn();
const isCompaniesObjectName = vi.fn();

vi.mock("@/lib/integrations/registry/enrich-company", () => ({
  enrichCompanyBySiren: (...args: unknown[]) => enrichCompanyBySiren(...args),
}));

vi.mock("@/lib/workspace/pilot-records", () => ({
  createPilotRecord: vi.fn(),
  getPilotRecord: (...args: unknown[]) => getPilotRecord(...args),
}));

vi.mock("@/lib/operations/member-record-permissions", () => ({
  assertCanCreateRecord: vi.fn(() => null),
  assertCanUpdateRecord: (...args: unknown[]) => assertCanUpdateRecord(...args),
}));

vi.mock("@/lib/integrations/registry/workspace-settings", () => ({
  assertRegistryIntegrationEnabled: (...args: unknown[]) =>
    assertRegistryIntegrationEnabled(...args),
  getWorkspaceRegistrySettings: vi.fn(async () => ({ enabled: true })),
}));

vi.mock("@/lib/integrations/registry/user-quota", () => ({
  requireUserRegistryQuota: (...args: unknown[]) => requireUserRegistryQuota(...args),
}));

vi.mock("@/lib/workspace/member-permissions", () => ({
  getMemberPermissionCapabilities: (...args: unknown[]) =>
    getMemberPermissionCapabilities(...args),
}));

vi.mock("@/lib/workspace/custom-object-schemas", () => ({
  listCustomObjectSchemas: (...args: unknown[]) => listCustomObjectSchemas(...args),
}));

vi.mock("@/lib/workspace/membership", () => ({
  requireWorkspaceMembership: (...args: unknown[]) => requireWorkspaceMembership(...args),
}));

vi.mock("@/lib/supabase/server", () => ({
  createClient: (...args: unknown[]) => createClient(...args),
}));

vi.mock("@/lib/i18n/locale", () => ({
  getAppLocale: (...args: unknown[]) => getAppLocale(...args),
}));

vi.mock("@/lib/integrations/registry/pilot/company-create-flow", () => ({
  isCompaniesObjectName: (...args: unknown[]) => isCompaniesObjectName(...args),
  mergeUserFieldsWithRegistryPatch: vi.fn(),
}));

vi.mock("@/lib/integrations/registry", () => ({
  searchCompanies: vi.fn(),
  searchCompanyBySiren: vi.fn(),
}));

vi.mock("@/lib/integrations/registry/field-mapper", () => ({
  mapRechercheCompanyToPatch: vi.fn(),
}));

vi.mock("@/lib/integrations/registry/import-dirigeants-as-contacts", () => ({
  importDirigeantsAsContacts: vi.fn(),
}));

vi.mock("@/lib/integrations/registry/provenance", () => ({
  setFieldsProvenance: vi.fn(),
}));

vi.mock("@/lib/integrations/registry/registry-search-format", () => ({
  formatCompanySearchRows: vi.fn(),
}));

vi.mock("@/lib/workspace/permission-resolution", () => ({
  sanitizeRecordValues: vi.fn((_id, _fields, values) => values),
}));

describe("enrichStandardViewCompanyFromRegistryAction", () => {
  const companiesSchema = {
    id: "schema-companies",
    name: "Companies",
    apiName: "companies",
    fields: [],
    isDefault: true,
    attachmentsEnabled: false,
    createdBy: null,
    updatedBy: null,
    createdAt: null,
    updatedAt: null,
  };

  beforeEach(() => {
    vi.clearAllMocks();
    getAppLocale.mockResolvedValue("en");
    requireWorkspaceMembership.mockResolvedValue({
      organizationId: "org-1",
      userId: "user-1",
    });
    createClient.mockResolvedValue({
      auth: {
        getUser: vi.fn(async () => ({ data: { user: { id: "user-1" } } })),
      },
    });
    getMemberPermissionCapabilities.mockResolvedValue({});
    assertCanUpdateRecord.mockReturnValue(null);
    assertRegistryIntegrationEnabled.mockResolvedValue(undefined);
    requireUserRegistryQuota.mockResolvedValue(undefined);
    listCustomObjectSchemas.mockResolvedValue({
      data: [companiesSchema],
      error: null,
    });
    isCompaniesObjectName.mockReturnValue(true);
    enrichCompanyBySiren.mockResolvedValue({
      ok: true,
      recordId: "rec-1",
      company: { siren: "552100554" },
      diff: { applied: [], skipped: [], pending: [] },
    });
    getPilotRecord.mockResolvedValue({
      ok: true,
      record: {
        id: "rec-1",
        name: "BNP PARIBAS",
        customData: { siren: "552100554" },
        createdAt: null,
        updatedAt: null,
        createdBy: null,
        updatedBy: null,
      },
    });
  });

  it("calls enrichCompanyBySiren with mode manual and returns the updated record", async () => {
    const { enrichStandardViewCompanyFromRegistryAction } = await import(
      "@/app/[locale]/dashboard/views/standard-company-create-actions"
    );

    const result = await enrichStandardViewCompanyFromRegistryAction({
      schemaId: "schema-companies",
      recordId: "rec-1",
      siren: "552100554",
    });

    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.record.id).toBe("rec-1");
    expect(enrichCompanyBySiren).toHaveBeenCalledWith(
      expect.objectContaining({
        organizationId: "org-1",
        userId: "user-1",
      }),
      expect.objectContaining({
        siren: "552100554",
        recordId: "rec-1",
        companySchema: companiesSchema,
        mode: "manual",
        includeIndustry: true,
      }),
    );
  });

  it("blocks when the member cannot update Companies", async () => {
    assertCanUpdateRecord.mockReturnValue("You cannot update this object.");
    const { enrichStandardViewCompanyFromRegistryAction } = await import(
      "@/app/[locale]/dashboard/views/standard-company-create-actions"
    );

    const result = await enrichStandardViewCompanyFromRegistryAction({
      schemaId: "schema-companies",
      recordId: "rec-1",
      siren: "552100554",
    });

    expect(result).toEqual({
      ok: false,
      error: "You cannot update this object.",
    });
    expect(enrichCompanyBySiren).not.toHaveBeenCalled();
  });
});
