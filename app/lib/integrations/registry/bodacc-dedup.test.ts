import { describe, expect, it, vi } from "vitest";

import { storePendingBodaccEvents } from "./bodacc-service";
import type { BodaccRecord, RegistryEnrichmentContext } from "./types";

function bodaccRecord(id: string): BodaccRecord {
  return {
    recordid: id,
    fields: {
      numerosiren: "552100554",
      typeavis_lib: "Modification",
      dateparution: "2025-03-12",
    },
  };
}

describe("storePendingBodaccEvents dedup", () => {
  it("skips already-known bodacc_record_id values", async () => {
    const existing = new Set<string>(["bodacc-1"]);
    const inserted: string[] = [];

    const ctx: RegistryEnrichmentContext = {
      organizationId: "org-1",
      userId: "user-1",
      supabase: {
        from: vi.fn((table: string) => {
          if (table === "registry_bodacc_events") {
            return {
              select: vi.fn(() => ({
                eq: vi.fn(() => ({
                  in: vi.fn(async (_column: string, ids: string[]) => ({
                    data: ids
                      .filter((id) => existing.has(id))
                      .map((bodacc_record_id) => ({ bodacc_record_id })),
                    error: null,
                  })),
                })),
              })),
              insert: vi.fn((row: { bodacc_record_id: string }) => ({
                select: vi.fn(() => ({
                  maybeSingle: vi.fn(async () => {
                    inserted.push(row.bodacc_record_id);
                    return { data: { id: `event-${row.bodacc_record_id}` }, error: null };
                  }),
                })),
              })),
            };
          }
          return {};
        }),
      } as never,
    };

    const result = await storePendingBodaccEvents(ctx, {
      companyRecordId: "company-1",
      records: [bodaccRecord("bodacc-1"), bodaccRecord("bodacc-2")],
    });

    expect(result.skippedIds).toEqual(["bodacc-1"]);
    expect(result.insertedIds).toHaveLength(1);
    expect(inserted).toEqual(["bodacc-2"]);
  });

  it("treats unique-constraint errors as skipped duplicates", async () => {
    const ctx: RegistryEnrichmentContext = {
      organizationId: "org-1",
      userId: "user-1",
      supabase: {
        from: vi.fn(() => ({
          select: vi.fn(() => ({
            eq: vi.fn(() => ({
              in: vi.fn(async () => ({ data: [], error: null })),
            })),
          })),
          insert: vi.fn(() => ({
            select: vi.fn(() => ({
              maybeSingle: vi.fn(async () => ({
                data: null,
                error: { code: "23505", message: "duplicate key" },
              })),
            })),
          })),
        })),
      } as never,
    };

    const result = await storePendingBodaccEvents(ctx, {
      companyRecordId: "company-1",
      records: [bodaccRecord("bodacc-race")],
    });

    expect(result.insertedIds).toHaveLength(0);
    expect(result.skippedIds).toEqual(["bodacc-race"]);
  });
});
