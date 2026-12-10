"use client";

import { useLocale, useTranslations } from "next-intl";
import { useEffect, useRef } from "react";

import { FOOTER_LINK_ICONS, FooterSideIcons } from "@/components/site/footer-side-icons";
import { FooterSocialIcons } from "@/components/site/footer-social-icons";
import { ThemeToggle } from "@/components/theme/theme-toggle";
import { Link } from "@/i18n/navigation";
import type { AppLocale } from "@/i18n/config";
import { localizeMarketingHref } from "@/lib/i18n/nav-hrefs";
import { LEGAL_COMPANY } from "@/lib/legal/company";
import {
  PUBLIC_FEATURE_LINKS,
  PUBLIC_USE_CASE_LINKS,
  PUBLIC_VERTICAL_LINKS,
} from "@/lib/site/nav-config";
import { cn } from "@/lib/utils";

type SiteFooterProps = {
  className?: string;
};

type FooterGroupKey = "product" | "solutions" | "forTeams" | "resources";

type I18nFooterPath = "/blog" | "/help" | "/privacy" | "/terms" | "/docs/api";

type FooterLinkEntry = {
  id: string;
} & (
  | { kind: "i18n"; href: I18nFooterPath }
  | { kind: "marketing"; href: string }
  | { kind: "external"; href: string }
);

const FOOTER_GROUPS: {
  key: FooterGroupKey;
  icon: keyof typeof FOOTER_LINK_ICONS;
  links: FooterLinkEntry[];
}[] = [
  {
    key: "product",
    icon: "workflow",
    links: PUBLIC_FEATURE_LINKS.map((link) => ({
      id: link.id,
      kind: "marketing" as const,
      href: link.href,
    })),
  },
  {
    key: "solutions",
    icon: "sparkles",
    links: PUBLIC_USE_CASE_LINKS.map((link) => ({
      id: link.href.replace("/use-cases/", ""),
      kind: "marketing" as const,
      href: link.href,
    })),
  },
  {
    key: "forTeams",
    icon: "book",
    links: PUBLIC_VERTICAL_LINKS.map((link) => ({
      id: link.id,
      kind: "marketing" as const,
      href: link.href,
    })),
  },
  {
    key: "resources",
    icon: "book",
    links: [
      { id: "blog", kind: "i18n", href: "/blog" },
      { id: "help", kind: "i18n", href: "/help" },
      { id: "api", kind: "i18n", href: "/docs/api" },
      { id: "privacy", kind: "i18n", href: "/privacy" },
      { id: "terms", kind: "i18n", href: "/terms" },
      {
        id: "contact",
        kind: "external",
        href: `mailto:${LEGAL_COMPANY.contactEmail}`,
      },
    ],
  },
];

export function SiteFooter({ className }: SiteFooterProps) {
  const locale = useLocale() as AppLocale;
  const t = useTranslations("footer");
  const tFeatures = useTranslations("navMenus.features");
  const tUseCases = useTranslations("navMenus.use-cases");
  const tResources = useTranslations("navMenus.resources");
  const footerRef = useRef<HTMLElement>(null);
  const year = new Date().getFullYear();

  function linkLabel(groupKey: FooterGroupKey, itemId: string): string {
    if (groupKey === "product") {
      if (itemId === "all-features") {
        return tFeatures("viewAllFeatures");
      }
      return tFeatures(`items.${itemId}.title`);
    }
    if (groupKey === "solutions" || groupKey === "forTeams") {
      return tUseCases(`items.${itemId}.title`);
    }
    if (itemId === "contact") {
      return t("links.contact");
    }
    return tResources(`items.${itemId}.title`);
  }

  useEffect(() => {
    const footer = footerRef.current;
    if (!footer) return;

    const reveal = () => footer.classList.add("footer-ready");

    // Always reveal eventually — IntersectionObserver can miss short pages
    // or odd thresholds and leave .footer-reveal at opacity: 0.
    const fallback = window.setTimeout(reveal, 900);

    const observer = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            reveal();
            observer.unobserve(entry.target);
            window.clearTimeout(fallback);
          }
        });
      },
      { threshold: 0.08, rootMargin: "0px 0px -2% 0px" },
    );

    observer.observe(footer);
    return () => {
      window.clearTimeout(fallback);
      observer.disconnect();
    };
  }, []);

  return (
    <footer ref={footerRef} className={cn("site-footer", className)}>
      <FooterSideIcons />

      <div className="wrap footer-inner">
        <div className="footer-brand footer-reveal">
          <Link href="/" className="footer-logo">
            OSTRATA
            <span className="footer-dot" aria-hidden="true" />
          </Link>
          <p className="footer-tagline">{t("tagline")}</p>
          <FooterSocialIcons
            labels={{
              group: t("social.label"),
              linkedin: t("social.linkedin"),
              x: t("social.x"),
            }}
          />
          <p className="footer-copy">© {year} OSTRATA</p>
          <ThemeToggle variant="footer" />
        </div>

        <div className="footer-nav">
          {FOOTER_GROUPS.map((group, groupIndex) => {
            const GroupIcon = FOOTER_LINK_ICONS[group.icon];
            const groupTitle = t(`groups.${group.key}`);
            return (
              <nav
                key={group.key}
                className={cn("footer-column footer-reveal", `footer-reveal--d${groupIndex + 1}`)}
                aria-label={groupTitle}
              >
                <div className="footer-column-head">
                  <span className="footer-column-icon" aria-hidden="true">
                    <GroupIcon strokeWidth={2} />
                  </span>
                  <span className="footer-column-title">{groupTitle}</span>
                </div>
                <ul className="footer-column-list">
                  {group.links.map((link) => (
                    <li key={`${group.key}-${link.id}`}>
                      {link.kind === "external" ? (
                        <a href={link.href} className="footer-link">
                          {linkLabel(group.key, link.id)}
                        </a>
                      ) : link.kind === "i18n" ? (
                        <Link href={link.href} className="footer-link">
                          {linkLabel(group.key, link.id)}
                        </Link>
                      ) : (
                        <a
                          href={localizeMarketingHref(link.href, locale)}
                          className="footer-link"
                        >
                          {linkLabel(group.key, link.id)}
                        </a>
                      )}
                    </li>
                  ))}
                </ul>
              </nav>
            );
          })}
        </div>
      </div>
    </footer>
  );
}
