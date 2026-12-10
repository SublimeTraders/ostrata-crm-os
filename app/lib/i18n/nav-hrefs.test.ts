import { describe, expect, it } from "vitest";

import { localizeMarketingHref } from "@/lib/i18n/nav-hrefs";

describe("localizeMarketingHref", () => {
  it("localizes every use-case href including newer pages (OS-75)", () => {
    expect(localizeMarketingHref("/use-cases/capture-leads-with-forms", "fr")).toBe(
      "/fr/cas-d-usage/capturer-des-leads-avec-formulaires",
    );
    expect(localizeMarketingHref("/use-cases/send-emails-from-operations", "fr")).toBe(
      "/fr/cas-d-usage/envoyer-des-emails-depuis-operations",
    );
    expect(localizeMarketingHref("/use-cases/enrich-company-records", "fr")).toBe(
      "/fr/cas-d-usage/enrichir-fiches-entreprises",
    );
    expect(localizeMarketingHref("/use-cases/manage-deal-pipeline", "fr")).toBe(
      "/fr/cas-d-usage/gerer-pipeline-commercial",
    );
  });

  it("keeps English use-case paths on en locale", () => {
    expect(localizeMarketingHref("/use-cases/capture-leads-with-forms", "en")).toBe(
      "/use-cases/capture-leads-with-forms",
    );
  });

  it("localizes feature and vertical hrefs", () => {
    expect(localizeMarketingHref("/features/web-forms", "fr")).toBe(
      "/fr/fonctionnalites/formulaires-web",
    );
    expect(localizeMarketingHref("/verticals/small-business", "fr")).toBe(
      "/fr/secteurs/petites-entreprises",
    );
    expect(localizeMarketingHref("/features", "fr")).toBe("/fr/fonctionnalites");
    expect(localizeMarketingHref("/conversational-crm-smb", "fr")).toBe(
      "/fr/crm-conversationnel-pme",
    );
    expect(localizeMarketingHref("/conversational-crm-smb", "en")).toBe(
      "/conversational-crm-smb",
    );
    expect(localizeMarketingHref("/ai-crm-smb", "fr")).toBe("/fr/crm-ia-pme");
    expect(localizeMarketingHref("/ai-crm-smb", "en")).toBe("/ai-crm-smb");
    expect(localizeMarketingHref("/crm-mcp", "fr")).toBe("/fr/crm-mcp");
    expect(localizeMarketingHref("/crm-mcp", "en")).toBe("/crm-mcp");
  });
});
