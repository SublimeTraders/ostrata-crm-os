import { describe, expect, it } from "vitest";

import {
  localizePathname,
  resolveMarketingCanonicalKeyLoose,
} from "@/lib/i18n/marketing-slugs";

describe("localizePathname", () => {
  it("maps personal settings between en and fr without dashboard prefix collision", () => {
    expect(localizePathname("/fr/tableau-de-bord/personnel/parametres", "en")).toBe(
      "/dashboard/personal/settings",
    );
    expect(localizePathname("/dashboard/personal/settings", "fr")).toBe(
      "/fr/tableau-de-bord/personnel/parametres",
    );
    expect(localizePathname("/tableau-de-bord/personnel/parametres", "en")).toBe(
      "/dashboard/personal/settings",
    );
  });

  it("maps live view detail paths with locale-specific slugs", () => {
    const viewId = "abc-123";
    expect(localizePathname(`/dashboard/views/${viewId}`, "fr")).toBe(
      `/fr/tableau-de-bord/vues/${viewId}`,
    );
    expect(localizePathname(`/fr/tableau-de-bord/vues/${viewId}`, "en")).toBe(
      `/dashboard/views/${viewId}`,
    );
  });

  it("maps setup object and field detail paths with locale-specific slugs", () => {
    const objectId = "d5c8b427-c23f-4f52-bf4f-009f1cfd878b";
    const fieldApiName = "email";
    expect(localizePathname(`/dashboard/objects/${objectId}`, "fr")).toBe(
      `/fr/tableau-de-bord/objets/${objectId}`,
    );
    expect(localizePathname(`/fr/tableau-de-bord/objets/${objectId}`, "en")).toBe(
      `/dashboard/objects/${objectId}`,
    );
    expect(localizePathname(`/dashboard/fields/${objectId}/${fieldApiName}`, "fr")).toBe(
      `/fr/tableau-de-bord/champs/${objectId}/${fieldApiName}`,
    );
    expect(
      localizePathname(`/fr/tableau-de-bord/champs/${objectId}/${fieldApiName}`, "en"),
    ).toBe(`/dashboard/fields/${objectId}/${fieldApiName}`);
  });

  it("maps setup member, permission, and form subpaths", () => {
    expect(localizePathname("/dashboard/members/new", "fr")).toBe(
      "/fr/tableau-de-bord/membres/new",
    );
    expect(localizePathname("/dashboard/permissions/new", "fr")).toBe(
      "/fr/tableau-de-bord/permissions/new",
    );
    expect(localizePathname("/dashboard/forms/new", "fr")).toBe(
      "/fr/tableau-de-bord/formulaires/new",
    );
    expect(localizePathname("/dashboard/webhooks", "fr")).toBe(
      "/fr/tableau-de-bord/webhooks",
    );
    expect(localizePathname("/dashboard/integrations/google", "fr")).toBe(
      "/fr/tableau-de-bord/integrations/google",
    );
    expect(localizePathname("/dashboard/integrations/registry", "fr")).toBe(
      "/fr/tableau-de-bord/integrations/registry",
    );
    expect(localizePathname("/fr/tableau-de-bord/parametres", "en")).toBe(
      "/dashboard/settings",
    );
    expect(localizePathname("/fr/tableau-de-bord/personnel/connexion", "en")).toBe(
      "/dashboard/personal/connect",
    );
    expect(localizePathname("/dashboard/import/history", "fr")).toBe(
      "/fr/tableau-de-bord/import/historique",
    );
  });

  it("maps onboarding create/join/payment between en and fr", () => {
    expect(localizePathname("/onboarding/create", "fr")).toBe("/fr/prise-en-main/creer");
    expect(localizePathname("/fr/prise-en-main/creer", "en")).toBe("/onboarding/create");
    expect(localizePathname("/onboarding/join", "fr")).toBe("/fr/prise-en-main/rejoindre");
    expect(localizePathname("/fr/prise-en-main/rejoindre", "en")).toBe("/onboarding/join");
    expect(localizePathname("/onboarding/payment", "fr")).toBe("/fr/prise-en-main/paiement");
    expect(localizePathname("/fr/prise-en-main/paiement", "en")).toBe(
      "/onboarding/payment",
    );
    expect(localizePathname("/onboarding/plans", "fr")).toBe("/fr/prise-en-main/offres");
    expect(localizePathname("/fr/prise-en-main/offres", "en")).toBe("/onboarding/plans");
    expect(localizePathname("/onboarding/trial", "fr")).toBe("/fr/prise-en-main/essai");
    expect(localizePathname("/fr/prise-en-main/essai", "en")).toBe("/onboarding/trial");
    expect(localizePathname("/onboarding", "fr")).toBe("/fr/prise-en-main");
    expect(localizePathname("/fr/prise-en-main", "en")).toBe("/onboarding");
  });

  it("maps homepage between en and fr", () => {
    expect(localizePathname("/", "fr")).toBe("/fr");
    expect(localizePathname("/fr", "en")).toBe("/");
  });

  it("does not emit literal [slug] segments for resolved marketing paths", () => {
    expect(localizePathname("/use-cases/manage-deal-pipeline", "fr")).toBe(
      "/fr/cas-d-usage/gerer-pipeline-commercial",
    );
  });

  it("accepts English use-case slugs under FR locale (OS-75)", () => {
    expect(
      resolveMarketingCanonicalKeyLoose(
        "use-case",
        "capture-leads-with-forms",
        "fr",
      ),
    ).toBe("capture-leads-with-forms");
    expect(
      resolveMarketingCanonicalKeyLoose(
        "use-case",
        "capturer-des-leads-avec-formulaires",
        "fr",
      ),
    ).toBe("capture-leads-with-forms");
  });

  it("maps record notes feature slugs between en and fr", () => {
    expect(localizePathname("/features/notes", "fr")).toBe(
      "/fr/fonctionnalites/notes-sur-enregistrements",
    );
    expect(localizePathname("/fr/fonctionnalites/notes-sur-enregistrements", "en")).toBe(
      "/features/notes",
    );
  });
});
