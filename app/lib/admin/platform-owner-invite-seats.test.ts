import { describe, expect, it } from "vitest";

import { parsePlatformOwnerInviteRow } from "@/lib/admin/platform-owner-invite-row";
import {
  formatInviteSeatExpiryLabel,
  normalizeInviteSeatAllocation,
  resolveInviteSeatExpiresAtAtAccept,
} from "@/lib/admin/platform-owner-invite-seats";

describe("normalizeInviteSeatAllocation", () => {
  it("defaults to 1 seat and 30 days", () => {
    const result = normalizeInviteSeatAllocation({});
    expect(result).toEqual({
      ok: true,
      value: {
        seatCount: 1,
        seatExpiryMode: "30_days",
        seatExpiresAt: null,
      },
    });
  });

  it("accepts never with null seatExpiresAt", () => {
    const result = normalizeInviteSeatAllocation({
      seatCount: 5,
      seatExpiryMode: "never",
    });
    expect(result).toEqual({
      ok: true,
      value: {
        seatCount: 5,
        seatExpiryMode: "never",
        seatExpiresAt: null,
      },
    });
  });

  it("rejects invalid seat count", () => {
    expect(normalizeInviteSeatAllocation({ seatCount: 0 }).ok).toBe(false);
    expect(normalizeInviteSeatAllocation({ seatCount: 501 }).ok).toBe(false);
    expect(normalizeInviteSeatAllocation({ seatCount: 1.5 }).ok).toBe(false);
  });

  it("rejects date mode without a future date", () => {
    const now = new Date("2030-01-01T00:00:00.000Z");
    expect(
      normalizeInviteSeatAllocation({
        seatExpiryMode: "date",
        seatExpiresAt: null,
        now,
      }).ok,
    ).toBe(false);
    expect(
      normalizeInviteSeatAllocation({
        seatExpiryMode: "date",
        seatExpiresAt: "2029-12-31T00:00:00.000Z",
        now,
      }).ok,
    ).toBe(false);
  });

  it("accepts date mode with future ISO date", () => {
    const now = new Date("2030-01-01T00:00:00.000Z");
    const result = normalizeInviteSeatAllocation({
      seatCount: 3,
      seatExpiryMode: "date",
      seatExpiresAt: "2030-06-15T12:00:00.000Z",
      now,
    });
    expect(result).toEqual({
      ok: true,
      value: {
        seatCount: 3,
        seatExpiryMode: "date",
        seatExpiresAt: "2030-06-15T12:00:00.000Z",
      },
    });
  });
});

describe("resolveInviteSeatExpiresAtAtAccept", () => {
  it("never returns null", () => {
    expect(resolveInviteSeatExpiresAtAtAccept("never", null)).toBeNull();
  });

  it("30_days is ~30 days from now", () => {
    const before = Date.now();
    const expires = resolveInviteSeatExpiresAtAtAccept("30_days", null);
    expect(expires).toBeInstanceOf(Date);
    const deltaDays = (expires!.getTime() - before) / (24 * 60 * 60 * 1000);
    expect(deltaDays).toBeGreaterThan(29.9);
    expect(deltaDays).toBeLessThan(30.1);
  });

  it("date uses stored absolute expiry", () => {
    const expires = resolveInviteSeatExpiresAtAtAccept(
      "date",
      "2031-03-01T10:00:00.000Z",
    );
    expect(expires?.toISOString()).toBe("2031-03-01T10:00:00.000Z");
  });
});

describe("formatInviteSeatExpiryLabel", () => {
  it("labels modes for pending list", () => {
    expect(formatInviteSeatExpiryLabel("never", null)).toBe("Never");
    expect(formatInviteSeatExpiryLabel("30_days", null)).toBe("30 days");
    expect(formatInviteSeatExpiryLabel("date", "2030-06-15T12:00:00.000Z")).toMatch(
      /15/,
    );
  });
});

describe("parsePlatformOwnerInviteRow seats", () => {
  it("parses seat columns with defaults for missing values", () => {
    const row = parsePlatformOwnerInviteRow({
      id: "11111111-1111-4111-8111-111111111111",
      email: "a@b.com",
      recipient_name: "Ada",
      company_name: "Acme",
      locale: "en",
      token: "tok",
      status: "pending",
      expires_at: "2099-01-01T00:00:00.000Z",
      created_at: "2099-01-01T00:00:00.000Z",
      invited_by: "22222222-2222-4222-8222-222222222222",
      organization_id: null,
      auth_user_id: null,
      accepted_at: null,
    });
    expect(row.seatCount).toBe(1);
    expect(row.seatExpiryMode).toBe("30_days");
    expect(row.seatExpiresAt).toBeNull();
  });

  it("parses explicit seat allocation", () => {
    const row = parsePlatformOwnerInviteRow({
      id: "11111111-1111-4111-8111-111111111111",
      email: "a@b.com",
      recipient_name: "Ada",
      company_name: "Acme",
      locale: "en",
      token: "tok",
      status: "pending",
      expires_at: "2099-01-01T00:00:00.000Z",
      created_at: "2099-01-01T00:00:00.000Z",
      invited_by: "22222222-2222-4222-8222-222222222222",
      organization_id: null,
      auth_user_id: null,
      accepted_at: null,
      seat_count: 4,
      seat_expiry_mode: "date",
      seat_expires_at: "2030-06-15T12:00:00.000Z",
    });
    expect(row.seatCount).toBe(4);
    expect(row.seatExpiryMode).toBe("date");
    expect(row.seatExpiresAt).toBe("2030-06-15T12:00:00.000Z");
  });
});
