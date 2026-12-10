import { describe, expect, it } from "vitest";

import {
  hasAllPlatformAdminPermissions,
  parsePlatformAdminPermissions,
} from "@/lib/admin/platform-admin-permissions";

type SafeguardRow = {
  user_id: string;
  permissions: unknown;
  profiles: { status: string } | { status: string }[] | null;
};

function countActiveFull(rows: SafeguardRow[]): number {
  let activeFullCount = 0;
  for (const row of rows) {
    const profileJoin = row.profiles;
    const status = Array.isArray(profileJoin)
      ? profileJoin[0]?.status
      : profileJoin?.status;
    const permissions = parsePlatformAdminPermissions(row.permissions);
    if (status !== "inactive" && hasAllPlatformAdminPermissions(permissions)) {
      activeFullCount += 1;
    }
  }
  return activeFullCount;
}

describe("last full admin guard logic", () => {
  const rows: SafeguardRow[] = [
    {
      user_id: "a",
      permissions: {
        organizations: true,
        accounts: true,
        pricing: true,
        discountCodes: true,
        feedback: true,
        seo: true,
        aiPrompts: true,
        communications: true,
        admins: true,
      },
      profiles: { status: "active" },
    },
    {
      user_id: "b",
      permissions: {
        organizations: true,
        accounts: false,
        pricing: false,
        discountCodes: false,
        feedback: false,
        seo: false,
        aiPrompts: false,
        admins: false,
      },
      profiles: { status: "active" },
    },
  ];

  it("counts only active full-permission admins", () => {
    expect(countActiveFull(rows)).toBe(1);
  });

  it("would violate guard when demoting the only full admin", () => {
    const proposed = parsePlatformAdminPermissions({
      organizations: true,
      accounts: false,
      pricing: false,
      discountCodes: false,
      feedback: false,
      seo: false,
      aiPrompts: false,
      admins: false,
    });

    const nextRows = rows.map((row) =>
      row.user_id === "a" ? { ...row, permissions: proposed } : row,
    );

    expect(countActiveFull(nextRows)).toBe(0);
  });
});
