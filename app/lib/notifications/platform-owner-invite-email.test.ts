import { describe, expect, it } from "vitest";

import {
  buildPlatformOwnerInviteEmailContent,
  formatInviteSeatAllocationCopy,
} from "@/lib/notifications/platform-owner-invite-email";

describe("formatInviteSeatAllocationCopy", () => {
  it("describes 30-day single seat in English", () => {
    expect(
      formatInviteSeatAllocationCopy({
        seatCount: 1,
        seatExpiryMode: "30_days",
        locale: "en",
      }),
    ).toBe(
      "Your workspace will include 1 seat, expiring 30 days after you accept this invite.",
    );
  });

  it("describes never-expiring multi seats in French", () => {
    expect(
      formatInviteSeatAllocationCopy({
        seatCount: 3,
        seatExpiryMode: "never",
        locale: "fr",
      }),
    ).toBe("Votre espace de travail inclura 3 sièges, sans date d'expiration.");
  });

  it("includes absolute date for date mode", () => {
    const line = formatInviteSeatAllocationCopy({
      seatCount: 2,
      seatExpiryMode: "date",
      seatExpiresAt: "2030-06-15T12:00:00.000Z",
      locale: "en",
    });
    expect(line).toContain("2 seats");
    expect(line).toContain("valid until");
    expect(line).toMatch(/15/);
  });
});

describe("buildPlatformOwnerInviteEmailContent seats", () => {
  it("embeds seat allocation in html and text", () => {
    const content = buildPlatformOwnerInviteEmailContent({
      recipientName: "Jane",
      companyName: "Acme",
      inviteUrl: "https://example.com/welcome/token",
      expiresAt: "2099-01-01T00:00:00.000Z",
      locale: "en",
      seatCount: 5,
      seatExpiryMode: "30_days",
    });
    expect(content.textContent).toContain(
      "Your workspace will include 5 seats, expiring 30 days after you accept this invite.",
    );
    expect(content.htmlContent).toContain("5 seats");
    expect(content.htmlContent).toContain("30 days after you accept");
  });
});
