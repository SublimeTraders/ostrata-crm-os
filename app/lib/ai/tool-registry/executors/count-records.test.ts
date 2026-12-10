import { describe, it, expect, vi, beforeEach } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";

import { executeCountRecords, countCustomRecordsForSchema } from "./count-records";
import type { CustomObjectSchemaListItem } from "@/lib/workspace/custom-object-schemas";

describe("countCustomRecordsForSchema", () => {
  it("uses provided supabase client instead of creating new one", async () => {
    const mockQuery = {
      select: vi.fn().mockReturnThis(),
      eq: vi.fn(function(this: any) { return this; }),
    };

    (mockQuery.eq as any)
      .mockReturnValueOnce(mockQuery) // First eq() returns this for chaining
      .mockResolvedValueOnce({         // Second eq() returns the result
        count: 42,
        error: null,
      });

    const mockSupabase = {
      from: vi.fn().mockReturnValue(mockQuery),
    } as unknown as SupabaseClient;

    const schema = { id: "schema-1" } as Pick<CustomObjectSchemaListItem, "id">;
    const result = await countCustomRecordsForSchema(mockSupabase, {
      organizationId: "org-1",
      schema,
    });

    expect(result).toBe(42);
    expect(mockSupabase.from).toHaveBeenCalledWith("custom_records");
    expect(mockQuery.select).toHaveBeenCalledWith("id", { count: "exact", head: true });
    expect(mockQuery.eq).toHaveBeenCalledWith("org_id", "org-1");
    expect(mockQuery.eq).toHaveBeenCalledWith("schema_id", "schema-1");
  });

  it("returns 0 when count is null", async () => {
    const mockQuery = {
      select: vi.fn().mockReturnThis(),
      eq: vi.fn(function(this: any) { return this; }),
    };

    (mockQuery.eq as any)
      .mockReturnValueOnce(mockQuery)
      .mockResolvedValueOnce({
        count: null,
        error: null,
      });

    const mockSupabase = {
      from: vi.fn().mockReturnValue(mockQuery),
    } as unknown as SupabaseClient;

    const schema = { id: "schema-1" } as Pick<CustomObjectSchemaListItem, "id">;
    const result = await countCustomRecordsForSchema(mockSupabase, {
      organizationId: "org-1",
      schema,
    });

    expect(result).toBe(0);
  });

  it("returns null on database error", async () => {
    const mockQuery = {
      select: vi.fn().mockReturnThis(),
      eq: vi.fn(function(this: any) { return this; }),
    };

    (mockQuery.eq as any)
      .mockReturnValueOnce(mockQuery)
      .mockResolvedValueOnce({
        count: null,
        error: { message: "Database error" },
      });

    const mockSupabase = {
      from: vi.fn().mockReturnValue(mockQuery),
    } as unknown as SupabaseClient;

    const schema = { id: "schema-1" } as Pick<CustomObjectSchemaListItem, "id">;
    const result = await countCustomRecordsForSchema(mockSupabase, {
      organizationId: "org-1",
      schema,
    });

    expect(result).toBeNull();
  });
});
