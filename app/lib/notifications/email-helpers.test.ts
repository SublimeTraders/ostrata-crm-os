import { afterEach, describe, expect, it } from "vitest";

import { buildOwnerInviteUrl } from "@/lib/admin/build-owner-invite-url";
import { buildPlatformAdminInviteUrl } from "@/lib/admin/build-platform-admin-invite-url";
import { emailAbsoluteUrl, emailPath } from "@/lib/notifications/email-helpers";
import { buildMemberInviteUrl } from "@/lib/workspace/build-invite-url";

describe("emailPath", () => {
  it("keeps English logical paths unprefixed", () => {
    expect(emailPath("/login", "en")).toBe("/login");
    expect(emailPath("/register?notice=verify_code", "en")).toBe(
      "/register?notice=verify_code",
    );
    expect(emailPath("/dashboard/operations", "en")).toBe("/dashboard/operations");
  });

  it("uses French pathnames and /fr prefix for FR emails", () => {
    expect(emailPath("/login", "fr")).toBe("/fr/connexion");
    expect(emailPath("/register?notice=verify_code", "fr")).toBe(
      "/fr/inscription?notice=verify_code",
    );
    expect(emailPath("/forgot-password?notice=verify_code", "fr")).toBe(
      "/fr/mot-de-passe-oublie?notice=verify_code",
    );
    expect(emailPath("/onboarding", "fr")).toBe("/fr/prise-en-main");
    expect(emailPath("/dashboard/settings", "fr")).toBe("/fr/tableau-de-bord/parametres");
    expect(emailPath("/dashboard/operations", "fr")).toBe("/fr/tableau-de-bord/operations");
    expect(emailPath("/dashboard/approvals", "fr")).toBe("/fr/tableau-de-bord/approvals");
    expect(emailPath("/dashboard/export?job=abc", "fr")).toBe(
      "/fr/tableau-de-bord/export?job=abc",
    );
    expect(emailPath("/join/token-1", "fr")).toBe("/fr/join/token-1");
  });
});

describe("invite URL builders", () => {
  it("localizes invite CTA paths for French emails", () => {
    expect(buildMemberInviteUrl("https://app.ostrata.test", "tok", "fr")).toBe(
      "https://app.ostrata.test/fr/join/tok",
    );
    expect(buildOwnerInviteUrl("https://app.ostrata.test", "tok", "fr")).toBe(
      "https://app.ostrata.test/fr/welcome/tok",
    );
    expect(buildPlatformAdminInviteUrl("https://app.ostrata.test", "tok", "fr")).toBe(
      "https://app.ostrata.test/fr/platform-invite/tok",
    );
  });
});

describe("emailAbsoluteUrl", () => {
  afterEach(() => {
    delete process.env.NEXT_PUBLIC_SITE_URL;
  });

  it("prefixes origin onto the localized path", () => {
    process.env.NEXT_PUBLIC_SITE_URL = "https://app.ostrata.test";
    expect(emailAbsoluteUrl("/dashboard/operations", "fr")).toBe(
      "https://app.ostrata.test/fr/tableau-de-bord/operations",
    );
  });
});
