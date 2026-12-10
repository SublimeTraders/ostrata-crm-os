import { describe, expect, it, vi } from "vitest";

import type { CustomObjectSchemaListItem } from "@/lib/workspace/custom-object-schemas";

import { buildEnrichmentDiff } from "./diff-builder";
import { applyEnrichmentPatch, enrichCompanyBySiren } from "./enrich-company";
import type { RechercheEntrepriseCompany, RegistryEnrichmentContext } from "./types";

const companyFixture: RechercheEntrepriseCompany = {
  siren: "552100554",
  nom_complet: "BNP PARIBAS",
  siege: {
    siret: "55210055400015",
    adresse: "16 BOULEVARD DES ITALIENS",
    code_postal: "75009",
    libelle_commune: "PARIS",
  },
  activite_principale: "64.19Z",
  nature_juridique: "5710",
  date_creation: "2000-05-23",
  etat_administratif: "A",
  tranche_effectif_salarie: "52",
};

function createMockSupabase(input?: {
  customData?: Record<string, unknown>;
}) {
  const customData = { ...(input?.customData ?? {}) };
  return {
    from: vi.fn((table: string) => {
      if (table === "custom_records") {
        return {
          select: vi.fn(() => ({
            eq: vi.fn(() => ({
              eq: vi.fn(() => ({
                eq: vi.fn(() => ({
                  maybeSingle: vi.fn(async () => ({
                    data: { custom_data: customData },
                    error: null,
                  })),
                })),
              })),
            })),
          })),
        };
      }
      return {
        select: vi.fn(() => ({
          eq: vi.fn(() => ({
            eq: vi.fn(async () => ({ data: [], error: null })),
          })),
        })),
        upsert: vi.fn(async () => ({ error: null })),
        insert: vi.fn(async () => ({ error: null })),
      };
    }),
  };
}

vi.mock("./workspace-settings", () => ({
  assertRegistryIntegrationEnabled: vi.fn(async () => undefined),
  getWorkspaceRegistrySettings: vi.fn(async () => ({ enabled: true })),
}));

vi.mock("./provenance", () => ({
  getRecordFieldProvenance: vi.fn(async () => ({ industry: "manual" })),
  setFieldsProvenance: vi.fn(async () => undefined),
}));

vi.mock("./log-enrichment", () => ({
  logRegistryEnrichment: vi.fn(async () => undefined),
}));

vi.mock("@/lib/workspace/pilot-records", () => ({
  updatePilotRecord: vi.fn(async () => ({
    ok: true,
    record: {
      id: "company-1",
      name: "BNP PARIBAS",
      customData: {},
      createdAt: null,
      updatedAt: null,
      createdBy: null,
      updatedBy: null,
    },
  })),
}));

vi.mock("./recherche-entreprises-client", async (importOriginal) => {
  const actual = await importOriginal<typeof import("./recherche-entreprises-client")>();
  return {
    ...actual,
    searchCompanyBySiren: vi.fn(async () => companyFixture),
  };
});

const companiesSchema = {
  id: "schema-companies",
  name: "Companies",
  apiName: "companies",
  fields: [],
} as unknown as CustomObjectSchemaListItem;

describe("enrichCompanyBySiren", () => {
  it(
    "enriches a company and defers manual conflicts",
    async () => {
      const ctx: RegistryEnrichmentContext = {
        organizationId: "org-1",
        userId: "user-1",
        supabase: createMockSupabase({ customData: { industry: "software_technology" } }) as never,
      };

      const result = await enrichCompanyBySiren(ctx, {
        recordId: "company-1",
        companySchema: companiesSchema,
        siren: "552100554",
      });

      expect(result.ok).toBe(true);
      if (!result.ok || "disambiguation" in result) {
        throw new Error("expected enriched result");
      }
      expect(result.company.siren).toBe("552100554");
      expect(result.diff.pending.some((field) => field.fieldApiName === "industry")).toBe(true);
      expect(result.diff.applied.some((field) => field.fieldApiName === "siren")).toBe(true);
    },
    15000,
  );

  it("accepts a renamed Companies display name when apiName is companies", async () => {
    const renamedSchema = {
      ...companiesSchema,
      name: "Sociétés",
      apiName: "companies",
    } as unknown as CustomObjectSchemaListItem;

    const ctx: RegistryEnrichmentContext = {
      organizationId: "org-1",
      userId: "user-1",
      supabase: createMockSupabase({ customData: {} }) as never,
    };

    const result = await enrichCompanyBySiren(ctx, {
      recordId: "company-1",
      companySchema: renamedSchema,
      siren: "552100554",
      mode: "manual",
    });

    expect(result.ok).toBe(true);
    if (!result.ok || "disambiguation" in result) {
      throw new Error("expected enriched result");
    }
    expect(result.company.siren).toBe("552100554");
  }, 15000);
});

describe("applyEnrichmentPatch", () => {
  it("applies only auto-safe fields in auto mode", async () => {
    const patch = { siren: "552100554", industry: "financial_services" };
    const diff = buildEnrichmentDiff(
      { industry: "software_technology" },
      patch,
      { industry: "manual" },
    );

    const ctx: RegistryEnrichmentContext = {
      organizationId: "org-1",
      userId: "user-1",
      supabase: createMockSupabase({ customData: { industry: "software_technology" } }) as never,
    };

    const { updatePilotRecord } = await import("@/lib/workspace/pilot-records");
    const result = await applyEnrichmentPatch(ctx, {
      recordId: "company-1",
      companySchema: companiesSchema,
      patch,
      diff,
      mode: "auto",
    });

    expect(result.ok).toBe(true);
    expect(updatePilotRecord).toHaveBeenCalledWith(
      expect.anything(),
      expect.objectContaining({
        values: { siren: "552100554" },
      }),
    );
  });

  it("force-overwrites mapped fields in manual mode", async () => {
    const patch = { siren: "552100554", industry: "financial_services" };
    const diff = buildEnrichmentDiff(
      { industry: "software_technology" },
      patch,
      { industry: "manual" },
    );

    const ctx: RegistryEnrichmentContext = {
      organizationId: "org-1",
      userId: "user-1",
      supabase: createMockSupabase({ customData: { industry: "software_technology" } }) as never,
    };

    const { updatePilotRecord } = await import("@/lib/workspace/pilot-records");
    vi.mocked(updatePilotRecord).mockClear();

    const result = await applyEnrichmentPatch(ctx, {
      recordId: "company-1",
      companySchema: companiesSchema,
      patch,
      diff,
      mode: "manual",
    });

    expect(result.ok).toBe(true);
    expect(updatePilotRecord).toHaveBeenCalledWith(
      expect.anything(),
      expect.objectContaining({
        values: {
          siren: "552100554",
          industry: "financial_services",
        },
      }),
    );
  });
});
