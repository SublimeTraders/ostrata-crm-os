import { beforeEach, describe, expect, it, vi } from "vitest";

type Row = Record<string, unknown>;

const tables = new Map<string, Row[]>();
const upserts: { table: string; onConflict: string }[] = [];

type Filter =
  | { op: "eq"; col: string; val: unknown }
  | { op: "is"; col: string; val: unknown }
  | { op: "gt"; col: string; val: unknown };

function matches(row: Row, filter: Filter): boolean {
  const value = row[filter.col];
  if (filter.op === "eq" || filter.op === "is") return value === filter.val;
  return String(value) > String(filter.val);
}

function query(table: string) {
  const filters: Filter[] = [];
  const builder = {
    select() {
      return builder;
    },
    eq(col: string, val: unknown) {
      filters.push({ op: "eq", col, val });
      return builder;
    },
    is(col: string, val: unknown) {
      filters.push({ op: "is", col, val });
      return builder;
    },
    gt(col: string, val: unknown) {
      filters.push({ op: "gt", col, val });
      return builder;
    },
    order() {
      return builder;
    },
    upsert(payload: Row, options?: { onConflict?: string }) {
      const onConflict = options?.onConflict ?? "";
      upserts.push({ table, onConflict });
      const cols = onConflict.split(",").map((col) => col.trim()).filter(Boolean);
      const rows = tables.get(table) ?? [];
      const index = rows.findIndex((row) =>
        cols.every((col) => row[col] === payload[col]),
      );
      const saved =
        index >= 0
          ? { ...rows[index], ...payload }
          : { id: crypto.randomUUID(), ...payload };
      if (index >= 0) rows[index] = saved;
      else rows.push(saved);
      tables.set(table, rows);
      return {
        select() {
          return {
            single: async () => ({ data: saved, error: null }),
          };
        },
      };
    },
    then(
      onFulfilled?: (value: { data: Row[]; error: null }) => unknown,
      onRejected?: (reason: unknown) => unknown,
    ) {
      const rows = (tables.get(table) ?? []).filter((row) =>
        filters.every((filter) => matches(row, filter)),
      );
      return Promise.resolve({ data: rows, error: null }).then(onFulfilled, onRejected);
    },
  };
  return builder;
}

vi.mock("@/lib/supabase/service-role", () => ({
  createServiceRoleClient: () => ({
    from: (table: string) => query(table),
  }),
}));

import { saveUserComposioConnection } from "./user-connections";
import { saveWorkspaceComposioDriveConnection } from "./workspace-drive-connections";

const ORG_A = "11111111-1111-4111-8111-111111111111";
const ORG_B = "22222222-2222-4222-8222-222222222222";
const USER_A = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const USER_B = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";
const ACCOUNT = "ca_shared";

function seedDrive(organizationId: string, email: string) {
  tables.set("workspace_composio_drive_connections", [
    {
      id: `drive-${organizationId}`,
      organization_id: organizationId,
      composio_connected_account_id: ACCOUNT,
      composio_user_id: "cu",
      connected_by: USER_B,
      account_email: email,
      account_label: null,
      is_primary: true,
      status: "active",
      last_error: null,
      connected_at: "2026-01-01T00:00:00.000Z",
    },
  ]);
}

function seedUser(input: { organizationId: string; userId: string; email: string }) {
  tables.set("user_composio_connections", [
    {
      id: `user-${input.organizationId}`,
      organization_id: input.organizationId,
      user_id: input.userId,
      toolkit: "gmail",
      composio_connected_account_id: ACCOUNT,
      composio_user_id: input.userId,
      account_email: input.email,
      account_label: null,
      is_primary: true,
      status: "active",
      last_error: null,
      connected_at: "2026-01-01T00:00:00.000Z",
    },
  ]);
}

describe("Composio connection save binding", () => {
  beforeEach(() => {
    tables.clear();
    upserts.length = 0;
  });

  it("refuses to move a Drive account that belongs to another organization", async () => {
    seedDrive(ORG_B, "b@example.com");
    await expect(
      saveWorkspaceComposioDriveConnection({
        organizationId: ORG_A,
        connectedBy: USER_A,
        composioConnectedAccountId: ACCOUNT,
        composioUserId: "cu",
        accountEmail: "a@example.com",
      }),
    ).rejects.toThrow("ACCOUNT_BOUND_ELSEWHERE");

    const rows = tables.get("workspace_composio_drive_connections") ?? [];
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({
      organization_id: ORG_B,
      account_email: "b@example.com",
    });
    expect(upserts).toHaveLength(0);
  });

  it("updates a Drive reconnect in the same organization without inserting a duplicate", async () => {
    seedDrive(ORG_A, "old@example.com");
    const saved = await saveWorkspaceComposioDriveConnection({
      organizationId: ORG_A,
      connectedBy: USER_A,
      composioConnectedAccountId: ACCOUNT,
      composioUserId: "cu",
      accountEmail: "new@example.com",
    });

    const rows = tables.get("workspace_composio_drive_connections") ?? [];
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({
      id: "drive-" + ORG_A,
      organization_id: ORG_A,
      account_email: "new@example.com",
    });
    expect(saved.accountEmail).toBe("new@example.com");
    expect(upserts).toEqual([
      {
        table: "workspace_composio_drive_connections",
        onConflict: "organization_id,composio_connected_account_id",
      },
    ]);
  });

  it("refuses to move a personal account bound to another organization", async () => {
    seedUser({ organizationId: ORG_B, userId: USER_B, email: "b@example.com" });
    await expect(
      saveUserComposioConnection({
        organizationId: ORG_A,
        userId: USER_A,
        toolkit: "gmail",
        composioConnectedAccountId: ACCOUNT,
        composioUserId: USER_A,
        accountEmail: "a@example.com",
      }),
    ).rejects.toThrow("ACCOUNT_BOUND_ELSEWHERE");

    const rows = tables.get("user_composio_connections") ?? [];
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({
      organization_id: ORG_B,
      user_id: USER_B,
      account_email: "b@example.com",
    });
    expect(upserts).toHaveLength(0);
  });

  it("refuses to bind a personal account that another user in the organization already has", async () => {
    seedUser({ organizationId: ORG_A, userId: USER_B, email: "b@example.com" });
    await expect(
      saveUserComposioConnection({
        organizationId: ORG_A,
        userId: USER_A,
        toolkit: "gmail",
        composioConnectedAccountId: ACCOUNT,
        composioUserId: USER_A,
      }),
    ).rejects.toThrow("ACCOUNT_BOUND_ELSEWHERE");
    expect(tables.get("user_composio_connections")?.[0]?.user_id).toBe(USER_B);
    expect(upserts).toHaveLength(0);
  });

  it("updates a personal reconnect for the same user without inserting a duplicate", async () => {
    seedUser({ organizationId: ORG_A, userId: USER_A, email: "old@example.com" });
    await saveUserComposioConnection({
      organizationId: ORG_A,
      userId: USER_A,
      toolkit: "gmail",
      composioConnectedAccountId: ACCOUNT,
      composioUserId: USER_A,
      accountEmail: "new@example.com",
    });
    const rows = tables.get("user_composio_connections") ?? [];
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({
      organization_id: ORG_A,
      user_id: USER_A,
      account_email: "new@example.com",
    });
    expect(upserts[0]?.onConflict).toBe(
      "organization_id,composio_connected_account_id",
    );
  });
});
