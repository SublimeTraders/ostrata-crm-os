import { describe, expect, it, vi } from "vitest";

import type { CustomObjectSchemaListItem } from "@/lib/workspace/custom-object-schemas";

import { importDirigeantsAsContacts } from "./import-dirigeants-as-contacts";
import type { RegistryEnrichmentContext } from "./types";

vi.mock("./log-enrichment", () => ({
  logRegistryEnrichment: vi.fn(async () => undefined),
}));

const createPilotRecord = vi.fn();

vi.mock("@/lib/workspace/pilot-records", () => ({
  createPilotRecord: (...args: unknown[]) => createPilotRecord(...args),
}));

function mockSupabase(existingContacts: Array<{ id: string; custom_data: Record<string, unknown> }>) {
  return {
    from: vi.fn((table: string) => {
      if (table !== "custom_records") {
        return {};
      }
      return {
        select: vi.fn(() => ({
          eq: vi.fn(() => ({
            eq: vi.fn(() => ({
              eq: vi.fn(() => ({
                limit: vi.fn(async () => ({ data: existingContacts, error: null })),
              })),
            })),
          })),
        })),
      };
    }),
  };
}

describe("importDirigeantsAsContacts", () => {
  it("creates contacts for selected dirigeants and skips duplicates", async () => {
    createPilotRecord.mockReset();
    createPilotRecord.mockResolvedValue({
      ok: true,
      recordId: "contact-new",
      recordName: "Jean Dupont",
      record: { customData: {} },
    });

    const ctx: RegistryEnrichmentContext = {
      organizationId: "org-1",
      userId: "user-1",
      supabase: mockSupabase([
        {
          id: "contact-existing",
          custom_data: {
            company: "company-1",
            first_name: "Marie",
            last_name: "Martin",
            registry_role: "Directeur général",
          },
        },
      ]) as never,
    };

    const result = await importDirigeantsAsContacts(ctx, {
      companyRecordId: "company-1",
      companyRecordName: "ACME SAS",
      companySchema: {
        id: "schema-companies",
        name: "Companies",
        apiName: "companies",
        fields: [],
      } as unknown as CustomObjectSchemaListItem,
      contactsSchema: {
        id: "schema-contacts",
        name: "Contacts",
        apiName: "contacts",
        fields: [],
      } as unknown as CustomObjectSchemaListItem,
      siren: "552100554",
      selections: [
        {
          key: "pp-1",
          dirigeant: {
            type: "PP",
            prenom: "Jean",
            nom: "Dupont",
            fonction: "Président",
          },
        },
        {
          key: "pp-2",
          dirigeant: {
            type: "PP",
            prenom: "Marie",
            nom: "Martin",
            fonction: "Directeur général",
          },
        },
      ],
    });

    expect(result.ok).toBe(true);
    if (!result.ok) {
      throw new Error("expected success");
    }
    expect(result.created).toHaveLength(1);
    expect(result.skipped).toHaveLength(1);
    expect(createPilotRecord).toHaveBeenCalledTimes(1);
    expect(createPilotRecord).toHaveBeenCalledWith(
      expect.anything(),
      expect.objectContaining({
        values: expect.objectContaining({
          first_name: "Jean",
          last_name: "Dupont",
          company: "company-1",
          contact_source: "registry",
          is_registry_contact: "true",
        }),
      }),
    );
  });

  it("maps PM dirigeants with legal-entity placeholder first name", async () => {
    createPilotRecord.mockReset();
    createPilotRecord.mockResolvedValue({
      ok: true,
      recordId: "contact-pm",
      recordName: "HOLDING SA",
      record: { customData: {} },
    });

    const ctx: RegistryEnrichmentContext = {
      organizationId: "org-1",
      userId: "user-1",
      supabase: mockSupabase([]) as never,
    };

    const result = await importDirigeantsAsContacts(ctx, {
      companyRecordId: "company-1",
      companyRecordName: "ACME SAS",
      companySchema: {
        id: "schema-companies",
        name: "Companies",
        apiName: "companies",
        fields: [],
      } as unknown as CustomObjectSchemaListItem,
      contactsSchema: {
        id: "schema-contacts",
        name: "Contacts",
        apiName: "contacts",
        fields: [],
      } as unknown as CustomObjectSchemaListItem,
      selections: [
        {
          key: "pm-1",
          dirigeant: {
            type: "PM",
            raison_sociale: "HOLDING SA",
            fonction: "Président",
          },
        },
      ],
    });

    expect(result.ok).toBe(true);
    expect(createPilotRecord).toHaveBeenCalledWith(
      expect.anything(),
      expect.objectContaining({
        values: expect.objectContaining({
          first_name: "(Legal entity)",
          last_name: "HOLDING SA",
          registry_role: "Président",
        }),
      }),
    );
  });
});
