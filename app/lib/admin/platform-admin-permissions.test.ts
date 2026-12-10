import { describe, expect, it } from "vitest";

import {
  FULL_PLATFORM_ADMIN_PERMISSIONS,
  hasAllPlatformAdminPermissions,
  hasAnyPlatformAdminPermission,
  parsePlatformAdminPermissions,
  sanitizeGrantedPlatformAdminPermissions,
  summarizePlatformAdminPermissions,
} from "@/lib/admin/platform-admin-permissions";

const ALL_FALSE = {
  organizations: false,
  accounts: false,
  pricing: false,
  discountCodes: false,
  feedback: false,
  seo: false,
  blog: false,
  aiPrompts: false,
  communications: false,
  admins: false,
  aiCredits: false,
};

describe("parsePlatformAdminPermissions", () => {
  it("returns all false for invalid input", () => {
    expect(parsePlatformAdminPermissions(null)).toEqual(ALL_FALSE);
  });

  it("reads known keys and ignores unknown keys", () => {
    expect(
      parsePlatformAdminPermissions({
        organizations: true,
        accounts: false,
        unknown: true,
      }),
    ).toEqual({
      ...ALL_FALSE,
      organizations: true,
    });
  });

  it("inherits pricing from accounts when pricing key is absent (legacy)", () => {
    expect(
      parsePlatformAdminPermissions({
        organizations: false,
        accounts: true,
        feedback: false,
        seo: false,
        admins: false,
      }).pricing,
    ).toBe(true);
  });

  it("inherits discountCodes for prior full-access blobs missing the key", () => {
    expect(
      parsePlatformAdminPermissions({
        organizations: true,
        accounts: true,
        pricing: true,
        feedback: true,
        seo: true,
        blog: true,
        aiPrompts: true,
        communications: true,
        admins: true,
      }).discountCodes,
    ).toBe(true);
  });

  it("inherits blog for prior full-access blobs missing the key", () => {
    expect(
      parsePlatformAdminPermissions({
        organizations: true,
        accounts: true,
        pricing: true,
        discountCodes: true,
        feedback: true,
        seo: true,
        aiPrompts: true,
        communications: true,
        admins: true,
      }).blog,
    ).toBe(true);
  });

  it("inherits aiCredits only for prior full-access blobs", () => {
    expect(
      parsePlatformAdminPermissions({
        organizations: true,
        accounts: true,
        pricing: true,
        discountCodes: true,
        feedback: true,
        seo: true,
        blog: true,
        aiPrompts: true,
        communications: true,
        admins: true,
      }).aiCredits,
    ).toBe(true);

    expect(
      parsePlatformAdminPermissions({
        organizations: true,
        accounts: true,
      }).aiCredits,
    ).toBe(false);
  });
});

describe("sanitizeGrantedPlatformAdminPermissions", () => {
  it("cannot grant permissions the grantor lacks", () => {
    const grantor = {
      ...ALL_FALSE,
      organizations: true,
    };

    expect(
      sanitizeGrantedPlatformAdminPermissions(
        {
          ...FULL_PLATFORM_ADMIN_PERMISSIONS,
        },
        grantor,
      ),
    ).toEqual({
      ...ALL_FALSE,
      organizations: true,
    });
  });
});

describe("permission helpers", () => {
  it("detects full access", () => {
    expect(hasAllPlatformAdminPermissions(FULL_PLATFORM_ADMIN_PERMISSIONS)).toBe(true);
    expect(
      hasAnyPlatformAdminPermission({
        ...FULL_PLATFORM_ADMIN_PERMISSIONS,
        accounts: false,
      }),
    ).toBe(true);
    expect(summarizePlatformAdminPermissions(FULL_PLATFORM_ADMIN_PERMISSIONS)).toBe("Full access");
  });
});
