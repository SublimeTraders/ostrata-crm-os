import { API_DOCS_PUBLIC_PATH } from "@/lib/api/v1/docs-content";
import { HELP_PUBLIC_PATH } from "@/lib/help/constants";
import { LEGAL_COMPANY } from "@/lib/legal/company";
import {
  PUBLIC_FEATURE_LINKS,
  PUBLIC_USE_CASE_LINKS,
  PUBLIC_VERTICAL_LINKS,
} from "@/lib/site/nav-config";

export type FooterIconId = "book" | "code" | "shield" | "file" | "mail" | "sparkles" | "workflow";

export type FooterLink = {
  label: string;
  href: string;
  external?: boolean;
};

export type FooterLinkGroup = {
  title: string;
  icon: FooterIconId;
  links: FooterLink[];
};

export const FOOTER_LINK_GROUPS: FooterLinkGroup[] = [
  {
    title: "Product",
    icon: "workflow",
    links: PUBLIC_FEATURE_LINKS.map((link) => ({
      label: link.id,
      href: link.href,
    })),
  },
  {
    title: "Solutions",
    icon: "sparkles",
    links: PUBLIC_USE_CASE_LINKS,
  },
  {
    title: "For teams",
    icon: "book",
    links: PUBLIC_VERTICAL_LINKS.map((link) => ({
      label: link.label,
      href: link.href,
    })),
  },
  {
    title: "Resources",
    icon: "book",
    links: [
      { label: "AI CRM News", href: "/blog" },
      { label: "Help center", href: HELP_PUBLIC_PATH },
      { label: "API documentation", href: API_DOCS_PUBLIC_PATH },
      { label: "Privacy policy", href: "/privacy" },
      { label: "Terms of service", href: "/terms" },
      { label: "Contact", href: `mailto:${LEGAL_COMPANY.contactEmail}`, external: true },
    ],
  },
];
