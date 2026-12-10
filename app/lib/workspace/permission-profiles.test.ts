import { describe, expect, it } from "vitest";

import {
  canAccessDashboardFeature,
  GUEST_PERMISSION_CAPABILITIES,
  FULL_PERMISSION_CAPABILITIES,
  parsePermissionCapabilities,
  serializePermissionCapabilities,
  STANDARD_USER_TEMPLATE_CAPABILITIES,
} from "@/lib/workspace/permission-profiles";

describe("dashboard feature permissions", () => {
  it("treats missing features.dashboard as all-on (legacy)", () => {
    const caps = parsePermissionCapabilities({
      record: { view: true, create: true, update: true, delete: true },
    });
    expect(caps.features).toBeUndefined();
    expect(canAccessDashboardFeature(caps, "create")).toBe(true);
    expect(canAccessDashboardFeature(caps, "read")).toBe(true);
    expect(canAccessDashboardFeature(caps, "edit")).toBe(true);
    expect(canAccessDashboardFeature(caps, "delete")).toBe(true);
  });

  it("guest template denies all dashboard CRED", () => {
    for (const action of ["create", "read", "edit", "delete"] as const) {
      expect(canAccessDashboardFeature(GUEST_PERMISSION_CAPABILITIES, action)).toBe(
        false,
      );
    }
  });

  it("full and standard templates allow all dashboard CRED", () => {
    for (const caps of [
      FULL_PERMISSION_CAPABILITIES,
      STANDARD_USER_TEMPLATE_CAPABILITIES,
    ]) {
      for (const action of ["create", "read", "edit", "delete"] as const) {
        expect(canAccessDashboardFeature(caps, action)).toBe(true);
      }
    }
  });

  it("round-trips features.dashboard through serialize/parse", () => {
    const serialized = serializePermissionCapabilities({
      features: {
        dashboard: { create: true, read: true, edit: false, delete: false },
      },
    });
    const parsed = parsePermissionCapabilities(serialized);
    expect(parsed.features?.dashboard).toEqual({
      create: true,
      read: true,
      edit: false,
      delete: false,
    });
    expect(canAccessDashboardFeature(parsed, "read")).toBe(true);
    expect(canAccessDashboardFeature(parsed, "edit")).toBe(false);
  });
});
