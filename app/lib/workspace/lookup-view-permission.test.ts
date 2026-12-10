import type { SupabaseClient } from "@supabase/supabase-js";
import { beforeEach, describe, expect, it, vi } from "vitest";

import type { PermissionCapabilities } from "@/lib/workspace/permission-profiles";

vi.mock("@/lib/workspace/member-permissions", () => ({
  getMemberPermissionCapabilities: vi.fn(),
}));

import { pilotPermissionDeniedView } from "@/lib/ai/pilot-ui-messages";
import { assertCanViewLookupTarget } from "@/lib/workspace/lookup-view-permission";
import { getMemberPermissionCapabilities } from "@/lib/workspace/member-permissions";

const LOOKUP_VIEW_DENIED_ERROR = pilotPermissionDeniedView("en");

const mockedCapabilities = vi.mocked(getMemberPermissionCapabilities);

/** Minimal client covering the schema probe in targetIsUsersLookup. */
function fakeSupabase(row: { name: string; api_name: string } | null): SupabaseClient {
  return {
    from: () => ({
      select: () => ({
        eq: () => ({
          eq: () => ({
            maybeSingle: async () => ({ data: row, error: null }),
          }),
        }),
      }),
    }),
  } as unknown as SupabaseClient;
}

const CRM_SCHEMA_ROW = { name: "Companies", api_name: "companies" };
const USERS_SCHEMA_ROW = { name: "Users", api_name: "users" };

function capabilitiesWithoutView(targetSchemaId: string): PermissionCapabilities {
  return {
    record: { view: true, create: true, update: true, delete: true },
    objects: { [targetSchemaId]: { view: false } },
  };
}

// targetIsUsersLookup caches per org+schema for 60s: use unique ids per test.
let seq = 0;
function ids() {
  seq += 1;
  return {
    organizationId: `org-${seq}`,
    targetSchemaId: `schema-${seq}`,
    userId: `user-${seq}`,
  };
}

beforeEach(() => {
  mockedCapabilities.mockReset();
});

describe("assertCanViewLookupTarget", () => {
  it("denies a member without view permission on the target schema (IDOR regression)", async () => {
    const { organizationId, targetSchemaId, userId } = ids();
    mockedCapabilities.mockResolvedValue(capabilitiesWithoutView(targetSchemaId));

    const denied = await assertCanViewLookupTarget(fakeSupabase(CRM_SCHEMA_ROW), {
      organizationId,
      userId,
      targetSchemaId,
    });

    expect(denied).toBe(LOOKUP_VIEW_DENIED_ERROR);
  });

  it("returns the localized denial message for the fr locale", async () => {
    const { organizationId, targetSchemaId, userId } = ids();
    mockedCapabilities.mockResolvedValue(capabilitiesWithoutView(targetSchemaId));

    const denied = await assertCanViewLookupTarget(fakeSupabase(CRM_SCHEMA_ROW), {
      organizationId,
      userId,
      targetSchemaId,
      locale: "fr",
    });

    expect(denied).toBe(pilotPermissionDeniedView("fr"));
  });

  it("denies when the global record view flag is off", async () => {
    const { organizationId, targetSchemaId, userId } = ids();
    mockedCapabilities.mockResolvedValue({
      record: { view: false, create: false, update: false, delete: false },
    });

    const denied = await assertCanViewLookupTarget(fakeSupabase(CRM_SCHEMA_ROW), {
      organizationId,
      userId,
      targetSchemaId,
    });

    expect(denied).toBe(LOOKUP_VIEW_DENIED_ERROR);
  });

  it("allows a member with view permission on the target schema", async () => {
    const { organizationId, targetSchemaId, userId } = ids();
    mockedCapabilities.mockResolvedValue({ record: { view: true } });

    const denied = await assertCanViewLookupTarget(fakeSupabase(CRM_SCHEMA_ROW), {
      organizationId,
      userId,
      targetSchemaId,
    });

    expect(denied).toBeNull();
  });

  it("exempts the Users virtual object even without view permission", async () => {
    const { organizationId, targetSchemaId, userId } = ids();
    mockedCapabilities.mockResolvedValue(capabilitiesWithoutView(targetSchemaId));

    const denied = await assertCanViewLookupTarget(fakeSupabase(USERS_SCHEMA_ROW), {
      organizationId,
      userId,
      targetSchemaId,
    });

    expect(denied).toBeNull();
  });

  it("exempts owner / assignee lookups without loading capabilities", async () => {
    for (const fieldApiName of ["owner", "assignee"]) {
      const { organizationId, targetSchemaId, userId } = ids();

      const denied = await assertCanViewLookupTarget(fakeSupabase(CRM_SCHEMA_ROW), {
        organizationId,
        userId,
        targetSchemaId,
        fieldApiName,
      });

      expect(denied).toBeNull();
    }
    expect(mockedCapabilities).not.toHaveBeenCalled();
  });

  it("does not exempt other field api names", async () => {
    const { organizationId, targetSchemaId, userId } = ids();
    mockedCapabilities.mockResolvedValue(capabilitiesWithoutView(targetSchemaId));

    const denied = await assertCanViewLookupTarget(fakeSupabase(CRM_SCHEMA_ROW), {
      organizationId,
      userId,
      targetSchemaId,
      fieldApiName: "company",
    });

    expect(denied).toBe(LOOKUP_VIEW_DENIED_ERROR);
  });
});
