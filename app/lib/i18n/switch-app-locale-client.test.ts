import { describe, expect, it } from "vitest";

import { resolveMarketingLocaleSwitchHref } from "@/lib/i18n/switch-app-locale-client";

describe("resolveMarketingLocaleSwitchHref", () => {
  it("uses alternate path for blog posts with different locale slugs", () => {
    expect(
      resolveMarketingLocaleSwitchHref({
        nextLocale: "fr",
        sourcePath: "/blog/electronic-invoicing-crm",
        search: "",
        alternateHref: "/fr/blog/facturation-electronique-crm",
      }),
    ).toBe("/fr/blog/facturation-electronique-crm");
  });

  it("uses pathname from absolute alternate hrefs even when host differs", () => {
    expect(
      resolveMarketingLocaleSwitchHref({
        nextLocale: "fr",
        sourcePath: "/blog/electronic-invoicing-crm",
        alternateHref: "https://ostrata.com/fr/blog/facturation-electronique-crm",
      }),
    ).toBe("/fr/blog/facturation-electronique-crm");
  });

  it("falls back to blog index when a blog article has no alternate", () => {
    expect(
      resolveMarketingLocaleSwitchHref({
        nextLocale: "fr",
        sourcePath: "/blog/english-only-post",
        alternateHref: null,
      }),
    ).toBe("/fr/blog");
  });

  it("keeps non-blog paths on localizePathname when no alternate exists", () => {
    expect(
      resolveMarketingLocaleSwitchHref({
        nextLocale: "fr",
        sourcePath: "/plans",
        alternateHref: null,
      }),
    ).toBe("/fr/plans");
  });
});
