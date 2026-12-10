import { describe, expect, it, vi } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";

vi.mock("@/lib/ai/schema-version", () => ({
  bumpOrganizationSchemaVersion: vi.fn(async () => undefined),
}));

import {
  appendFieldToObjectSchema,
  removeFieldFromObjectSchema,
  updateSelectFieldOptionsOnObjectSchema,
} from "@/lib/workspace/object-schema-mutations";
import { resetCustomObjectSchemaMetadataCache } from "@/lib/workspace/custom-object-schema-columns";
import type { SchemaFieldDefinition } from "@/lib/workspace/schema-definition";
import { serializeSchemaDefinitionDocument } from "@/lib/workspace/schema-definition-document";

const ORG_ID = "org-1";
const SCHEMA_ID = "schema-1";

function makeField(name: string, apiName: string, type = "text_short"): SchemaFieldDefinition {
  return {
    name,
    apiName,
    type,
    required: false,
    maxLength: type === "text_short" ? 255 : null,
    createdBy: "user-1",
    updatedBy: "user-1",
    createdAt: "2026-01-01T00:00:00.000Z",
    updatedAt: "2026-01-01T00:00:00.000Z",
  };
}

/**
 * In-memory stand-in for the custom_object_schemas table with PostgREST-like
 * conditional update semantics: an update filtered on updated_at only matches
 * when the stored value is identical (compare-and-swap).
 */
function createFakeSupabase(initialFields: SchemaFieldDefinition[]) {
  const state = {
    row: {
      id: SCHEMA_ID,
      org_id: ORG_ID,
      name: "Vehicles",
      api_name: "vehicles",
      created_by: "user-1",
      created_at: "2026-01-01T00:00:00.000Z",
      updated_by: "user-1",
      updated_at: "2026-01-01T00:00:00.000Z",
      schema_definition: serializeSchemaDefinitionDocument(initialFields, null),
    },
    writes: 0,
    casMisses: 0,
  };

  function selectBuilder() {
    const builder = {
      eq: () => builder,
      limit: async () => ({ data: [], error: null }),
      maybeSingle: async () => {
        // Yield once so concurrent callers can interleave reads before writes.
        await Promise.resolve();
        return { data: { ...state.row }, error: null };
      },
    };
    return builder;
  }

  function updateBuilder(patch: Record<string, unknown>) {
    const conditions: Array<{ column: string; value: unknown }> = [];
    const apply = () => {
      const matched = conditions.every((condition) =>
        condition.column === "updated_at" ? state.row.updated_at === condition.value : true,
      );
      if (!matched) {
        state.casMisses += 1;
        return { data: [], error: null };
      }
      state.writes += 1;
      state.row = { ...state.row, ...patch };
      return { data: [{ id: state.row.id }], error: null };
    };
    const builder = {
      eq: (column: string, value: unknown) => {
        conditions.push({ column, value });
        return builder;
      },
      is: (column: string, value: unknown) => {
        conditions.push({ column, value });
        return builder;
      },
      select: async () => {
        await Promise.resolve();
        return apply();
      },
      // Unconditional path (no metadata columns) awaits the builder directly.
      then: (resolve: (value: { data: unknown; error: null }) => void) => {
        resolve(apply());
      },
    };
    return builder;
  }

  const supabase = {
    from: (table: string) => {
      if (table !== "custom_object_schemas") {
        throw new Error(`Unexpected table: ${table}`);
      }
      return {
        select: () => selectBuilder(),
        update: (patch: Record<string, unknown>) => updateBuilder(patch),
      };
    },
  } as unknown as SupabaseClient;

  return { supabase, state };
}

function fieldsInDocument(document: unknown): string[] {
  const record = document as { fields?: Array<{ api_name?: string; apiName?: string }> };
  const list = Array.isArray(document)
    ? (document as Array<{ api_name?: string; apiName?: string }>)
    : (record.fields ?? []);
  return list.map((field) => field.api_name ?? field.apiName ?? "");
}

function addFieldInput(name: string, apiName: string) {
  return {
    name,
    apiName,
    type: "text_short" as const,
    required: false,
  };
}

describe("schema document mutations under concurrency", () => {
  it("concurrent add_field calls all land (none lost to stale snapshots)", async () => {
    resetCustomObjectSchemaMetadataCache();
    const { supabase, state } = createFakeSupabase([makeField("Existing", "existing")]);

    const names = Array.from({ length: 10 }, (_, i) => `field_${i}`);
    const results = await Promise.all(
      names.map((apiName) =>
        appendFieldToObjectSchema(supabase, ORG_ID, "user-1", SCHEMA_ID, addFieldInput(apiName, apiName)),
      ),
    );

    expect(results.every((result) => result.ok)).toBe(true);

    const finalFields = fieldsInDocument(state.row.schema_definition);
    for (const apiName of names) {
      expect(finalFields).toContain(apiName);
    }
    expect(finalFields).toContain("existing");
    // Every add must have raced through the CAS at least once overall.
    expect(state.writes).toBe(10);
  });

  it("a removed field stays removed when a concurrent add races it (no resurrection)", async () => {
    resetCustomObjectSchemaMetadataCache();
    const { supabase, state } = createFakeSupabase([
      makeField("Doomed", "doomed"),
      makeField("Keep", "keep"),
    ]);

    const [removeResult, addResult] = await Promise.all([
      removeFieldFromObjectSchema(supabase, ORG_ID, "user-1", SCHEMA_ID, "doomed"),
      appendFieldToObjectSchema(
        supabase,
        ORG_ID,
        "user-1",
        SCHEMA_ID,
        addFieldInput("Fresh", "fresh"),
      ),
    ]);

    expect(removeResult).toEqual({ ok: true });
    expect(addResult).toEqual({ ok: true, apiName: "fresh" });

    const finalFields = fieldsInDocument(state.row.schema_definition);
    expect(finalFields).not.toContain("doomed");
    expect(finalFields).toContain("fresh");
    expect(finalFields).toContain("keep");
  });

  it("concurrent option updates and removes on different fields both persist", async () => {
    resetCustomObjectSchemaMetadataCache();
    const { supabase, state } = createFakeSupabase([
      makeField("Statut", "statut", "select"),
      makeField("Temp", "temp"),
    ]);

    const [optionsResult, removeResult] = await Promise.all([
      updateSelectFieldOptionsOnObjectSchema(supabase, ORG_ID, "user-1", SCHEMA_ID, "statut", [
        { label: "Stock neuf", apiName: "stock_neuf" },
        { label: "Occasion", apiName: "occasion" },
      ]),
      removeFieldFromObjectSchema(supabase, ORG_ID, "user-1", SCHEMA_ID, "temp"),
    ]);

    expect(optionsResult).toEqual({ ok: true });
    expect(removeResult).toEqual({ ok: true });

    const finalFields = fieldsInDocument(state.row.schema_definition);
    expect(finalFields).toContain("statut");
    expect(finalFields).not.toContain("temp");

    const document = state.row.schema_definition as {
      fields: Array<{ api_name?: string; select_options?: Array<{ api_name: string }> }>;
    };
    const statut = document.fields.find((field) => field.api_name === "statut");
    expect(statut?.select_options?.map((option) => option.api_name)).toEqual([
      "stock_neuf",
      "occasion",
    ]);
  });

  it("a stale writer cannot match after a same-millisecond write (ABA guard)", async () => {
    resetCustomObjectSchemaMetadataCache();
    const { supabase, state } = createFakeSupabase([makeField("Existing", "existing")]);

    // Sequential writes within the same millisecond must still produce
    // strictly increasing updated_at values.
    await appendFieldToObjectSchema(supabase, ORG_ID, "user-1", SCHEMA_ID, addFieldInput("A", "a"));
    const firstUpdatedAt = state.row.updated_at;
    await appendFieldToObjectSchema(supabase, ORG_ID, "user-1", SCHEMA_ID, addFieldInput("B", "b"));
    const secondUpdatedAt = state.row.updated_at;

    expect(new Date(secondUpdatedAt).getTime()).toBeGreaterThan(
      new Date(firstUpdatedAt).getTime(),
    );
  });
});
