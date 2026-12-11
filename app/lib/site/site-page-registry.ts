// eslint-disable-next-line @typescript-eslint/ban-ts-comment
// @ts-nocheck -- OSS stub: page registry references stubbed content arrays as records
import { API_DOCS_PUBLIC_PATH } from "@/lib/api/v1/docs-content";
import { HELP_PUBLIC_PATH } from "@/lib/help/constants";
import {
  buildMarketingLocalizedPath,
  listMarketingCanonicalKeys,
  type MarketingContentKey,
} from "@/lib/i18n/marketing-slugs";
import { FEATURE_PAGES, FEATURE_SLUGS } from "@/lib/site/pages/content/features";
import { USE_CASE_PAGES, USE_CASE_SLUGS } from "@/lib/site/pages/content/use-cases";
import { VERTICAL_PAGES, VERTICAL_SLUGS } from "@/lib/site/pages/content/verticals";
import type { MarketingPageContent, MarketingPageType } from "@/lib/site/pages/types";

export type SitePageType =
  | "home"
  | "feature"
  | "use-case"
  | "vertical"
  | "doc"
  | "legal"
  | "guide";

export type SitePageSeoDefaults = {
  title: string;
  description: string;
  ogTitle: string;
  ogDescription: string;
  canonicalPath: string;
  indexable: boolean;
};

export type SitePageAiContext = {
  summary: string;
  productRefs: string[];
};

export type SitePageRegistryEntry = {
  path: string;
  type: SitePageType;
  label: string;
  seo: SitePageSeoDefaults;
  sitemap: {
    priority: number;
    changeFrequency: "always" | "hourly" | "daily" | "weekly" | "monthly" | "yearly" | "never";
  };
  aiContext: SitePageAiContext;
};

function featureEntry(
  slug: string,
  label: string,
  title: string,
  description: string,
  summary: string,
  productRefs: string[],
): SitePageRegistryEntry {
  const path = `/features/${slug}`;
  return {
    path,
    type: "feature",
    label,
    seo: {
      title,
      description,
      ogTitle: title,
      ogDescription: description,
      canonicalPath: path,
      indexable: true,
    },
    sitemap: { priority: 0.8, changeFrequency: "weekly" },
    aiContext: { summary, productRefs },
  };
}

function buildUseCaseEntry(
  slug: string,
  label: string,
  title: string,
  description: string,
  summary: string,
  productRefs: string[],
): SitePageRegistryEntry {
  const path = `/use-cases/${slug}`;
  return {
    path,
    type: "use-case",
    label,
    seo: {
      title,
      description,
      ogTitle: title,
      ogDescription: description,
      canonicalPath: path,
      indexable: true,
    },
    sitemap: { priority: 0.75, changeFrequency: "weekly" },
    aiContext: { summary, productRefs },
  };
}

function verticalEntry(
  slug: string,
  label: string,
  title: string,
  description: string,
  summary: string,
  productRefs: string[],
): SitePageRegistryEntry {
  const path = `/verticals/${slug}`;
  return {
    path,
    type: "vertical",
    label,
    seo: {
      title,
      description,
      ogTitle: title,
      ogDescription: description,
      canonicalPath: path,
      indexable: true,
    },
    sitemap: { priority: 0.7, changeFrequency: "weekly" },
    aiContext: { summary, productRefs },
  };
}

const STATIC_PAGES: SitePageRegistryEntry[] = [
  {
    path: "/",
    type: "home",
    label: "Home",
    seo: {
      title: "OSTRATA — AI-Piloted Headless CRM for Custom Data Models",
      description:
        "Define your own CRM schema, then work in chat with Pilot — create, search, and update records, pin Live Views, and manage teams on a multi-tenant platform.",
      ogTitle: "OSTRATA — AI-Piloted Headless CRM",
      ogDescription:
        "Custom objects and fields. Chat-first Operations. Live Views, permissions, Google and Telegram integrations.",
      canonicalPath: "/",
      indexable: true,
    },
    sitemap: { priority: 1, changeFrequency: "weekly" },
    aiContext: {
      summary:
        "OSTRATA is an AI-piloted headless CRM. Users define schemas and interact via natural language chat in Operations.",
      productRefs: ["getting-started", "operations-overview"],
    },
  },
  {
    path: "/plans",
    type: "legal",
    label: "Plans",
    seo: {
      title: "Plans — OSTRATA",
      description:
        "Free CRM for {upToPeople}. PRO from €17.10 excl. VAT / seat / month on annual (€205.20 excl. VAT / year). Start for free — no card. Paid seats unlock MCP, API, and multi-account.",
      ogTitle: "Plans — OSTRATA",
      ogDescription:
        "Free CRM for {upToPeople}. PRO from €17.10 excl. VAT / seat / month on annual (€205.20 excl. VAT / year). Start for free — no card. Paid seats unlock MCP, API, and multi-account.",
      canonicalPath: "/plans",
      indexable: true,
    },
    sitemap: { priority: 0.9, changeFrequency: "monthly" },
    aiContext: {
      summary: "OSTRATA plans page: Free CRM vs PRO paid seats, AI credits, and entitlements.",
      productRefs: ["getting-started"],
    },
  },
  {
    path: "/conversational-crm-smb",
    type: "guide",
    label: "Conversational CRM for SMBs",
    seo: {
      title: "CRM conversationnel pour PME — le guide complet | OSTRATA",
      description:
        "CRM conversationnel pour PME : pilotez fiches clients, relances et devis en langage naturel. Guide complet 2026 pour équipes commerciales industrielles.",
      ogTitle: "CRM conversationnel pour PME — le guide complet | OSTRATA",
      ogDescription:
        "CRM conversationnel pour PME : pilotez fiches clients, relances et devis en langage naturel. Guide complet 2026 pour équipes commerciales industrielles.",
      canonicalPath: "/conversational-crm-smb",
      indexable: true,
    },
    sitemap: { priority: 0.9, changeFrequency: "weekly" },
    aiContext: {
      summary:
        "Pillar guide defining conversational CRM for French SMBs: natural-language CRM operation, not support chatbots, with Pilot demos and Excel migration guidance.",
      productRefs: ["operations-overview", "setup-import", "getting-started"],
    },
  },
  {
    path: "/ai-crm-smb",
    type: "guide",
    label: "AI CRM for SMBs",
    seo: {
      title: "AI CRM for SMBs — the complete guide | OSTRATA",
      description:
        "AI CRM for SMBs: an AI that creates records, enriches company data, and prepares follow-ups for you. Complete 2026 guide — flexible schema, EU-hosted data.",
      ogTitle: "AI CRM for SMBs — the complete guide | OSTRATA",
      ogDescription:
        "AI CRM for SMBs: an AI that creates records, enriches company data, and prepares follow-ups for you. Complete 2026 guide — flexible schema, EU-hosted data.",
      canonicalPath: "/ai-crm-smb",
      indexable: true,
    },
    sitemap: { priority: 0.9, changeFrequency: "weekly" },
    aiContext: {
      summary:
        "Pillar guide defining AI CRM for SMBs: AI that executes CRM work (record creation, registry enrichment, follow-up prep, Live Views) versus AI features bolted onto classic CRMs, with live demos and a buyer checklist.",
      productRefs: ["operations-overview", "views-overview", "getting-started"],
    },
  },
  {
    path: "/siren-crm-enrichment",
    type: "guide",
    label: "SIREN CRM Enrichment",
    seo: {
      title: "SIREN enrichment in your CRM | OSTRATA",
      description:
        "Enrich companies with SIREN/INSEE data in Ostrata. Flexible-schema CRM, Pilot AI, EU-hosted. Start for free. PRO from €17.10 excl. VAT/seat/month.",
      ogTitle: "SIREN enrichment in your CRM | OSTRATA",
      ogDescription:
        "Enrich companies with SIREN/INSEE data in Ostrata. Flexible-schema CRM, Pilot AI, EU-hosted. Start for free. PRO from €17.10 excl. VAT/seat/month.",
      canonicalPath: "/siren-crm-enrichment",
      indexable: true,
    },
    sitemap: { priority: 0.9, changeFrequency: "weekly" },
    aiContext: {
      summary:
        "Pillar guide for SIREN/INSEE enrichment in French CRM: enrich company records with official French registry data (legal name, address, NAF code, workforce) in natural language via Pilot, with flexible schema, EU hosting, and native integration.",
      productRefs: ["operations-overview", "integrations-registry", "getting-started"],
    },
  },
  {
    path: "/crm-mcp",
    type: "guide",
    label: "CRM MCP for Claude and Cursor",
    seo: {
      title: "Connect Claude and Cursor to your CRM with MCP | OSTRATA",
      description:
        "Connect Claude or Cursor to Ostrata via MCP (PRO seat). Flexible-schema CRM, Pilot AI, SIREN, EU-hosted. Start for free. PRO from €17.10 excl. VAT/seat/month.",
      ogTitle: "Connect Claude and Cursor to your CRM with MCP | OSTRATA",
      ogDescription:
        "Connect Claude or Cursor to Ostrata via MCP (PRO seat). Flexible-schema CRM, Pilot AI, SIREN, EU-hosted. Start for free. PRO from €17.10 excl. VAT/seat/month.",
      canonicalPath: "/crm-mcp",
      indexable: true,
    },
    sitemap: { priority: 0.9, changeFrequency: "weekly" },
    aiContext: {
      summary:
        "Pillar guide for MCP integration: connect Claude Desktop, Cursor, and MCP clients to Ostrata CRM for live read/write access to contacts, companies, deals, and custom objects via controlled tools, with flexible schema, Pilot AI, and EU hosting.",
      productRefs: ["personal-mcp", "operations-overview", "setup-api", "getting-started"],
    },
  },
  {
    path: "/blog",
    type: "doc",
    label: "AI CRM News",
    seo: {
      title: "AI CRM News — OSTRATA",
      description:
        "News and insights on AI-powered CRM: product updates, guides, and analysis from the OSTRATA team.",
      ogTitle: "AI CRM News — OSTRATA",
      ogDescription:
        "News and insights on AI-powered CRM: product updates, guides, and analysis from the OSTRATA team.",
      canonicalPath: "/blog",
      indexable: true,
    },
    sitemap: { priority: 0.65, changeFrequency: "weekly" },
    aiContext: {
      summary: "Public AI CRM news: product updates, guides, and insights on AI-powered CRM.",
      productRefs: ["getting-started", "operations-overview"],
    },
  },
  {
    path: HELP_PUBLIC_PATH,
    type: "doc",
    label: "Help center",
    seo: {
      title: "Help — OSTRATA",
      description:
        "Platform help for OSTRATA: Operations, Live views, Setup, integrations, and how to use /guide in Pilot.",
      ogTitle: "Help — OSTRATA",
      ogDescription:
        "Guides for Operations, Live Views, Setup, permissions, integrations, and Pilot slash commands.",
      canonicalPath: HELP_PUBLIC_PATH,
      indexable: true,
    },
    sitemap: { priority: 0.6, changeFrequency: "weekly" },
    aiContext: {
      summary: "Public help center covering Operations, views, setup, and integrations.",
      productRefs: ["getting-started", "operations-overview", "views-overview"],
    },
  },
  {
    path: API_DOCS_PUBLIC_PATH,
    type: "doc",
    label: "API documentation",
    seo: {
      title: "API Documentation — OSTRATA",
      description:
        "REST API reference for OSTRATA workspace integrations — objects, records, schema, and authentication.",
      ogTitle: "API Documentation — OSTRATA",
      ogDescription: "REST API reference for workspace integrations with scoped API keys.",
      canonicalPath: API_DOCS_PUBLIC_PATH,
      indexable: true,
    },
    sitemap: { priority: 0.55, changeFrequency: "weekly" },
    aiContext: {
      summary: "Public REST API documentation for workspace integrations.",
      productRefs: ["setup-api"],
    },
  },
  {
    path: "/docs/mcp",
    type: "doc",
    label: "MCP documentation (redirect)",
    seo: {
      title: "MCP Documentation — OSTRATA",
      description:
        "Connect Claude, ChatGPT, and other MCP clients to your CRM with personal omk_ keys from Personal space → MCP.",
      ogTitle: "MCP Documentation — OSTRATA",
      ogDescription:
        "Remote MCP server at /api/mcp — member-scoped keys, Claude Code setup, and tool reference.",
      canonicalPath: API_DOCS_PUBLIC_PATH,
      indexable: false,
    },
    sitemap: { priority: 0.45, changeFrequency: "weekly" },
    aiContext: {
      summary: "Legacy MCP docs URL — redirects to the MCP section of the unified API documentation.",
      productRefs: ["personal-mcp"],
    },
  },
  {
    path: "/privacy",
    type: "legal",
    label: "Privacy policy",
    seo: {
      title: "Privacy Policy — OSTRATA",
      description:
        "How Example Operator collects, uses, and protects personal data when you use the OSTRATA platform.",
      ogTitle: "Privacy Policy — OSTRATA",
      ogDescription: "Privacy policy for the OSTRATA platform.",
      canonicalPath: "/privacy",
      indexable: true,
    },
    sitemap: { priority: 0.3, changeFrequency: "yearly" },
    aiContext: {
      summary: "Privacy policy for OSTRATA users and website visitors.",
      productRefs: [],
    },
  },
  {
    path: "/terms",
    type: "legal",
    label: "Terms of service",
    seo: {
      title: "Terms of Service — OSTRATA",
      description: "Terms governing access to and use of the OSTRATA platform.",
      ogTitle: "Terms of Service — OSTRATA",
      ogDescription: "Terms of service for the OSTRATA platform.",
      canonicalPath: "/terms",
      indexable: true,
    },
    sitemap: { priority: 0.3, changeFrequency: "yearly" },
    aiContext: {
      summary: "Terms of service for OSTRATA platform access.",
      productRefs: [],
    },
  },
  {
    path: "/features",
    type: "feature",
    label: "All features",
    seo: {
      title: "All Features — OSTRATA CRM Capabilities",
      description:
        "Browse every OSTRATA feature: Operations, Live Views, schema, import, export, web forms, webhooks, AI and Agents, integrations, MCP, API, and more.",
      ogTitle: "All Features — OSTRATA",
      ogDescription:
        "Complete index of OSTRATA CRM capabilities grouped by workspace, data, connectivity, and trust.",
      canonicalPath: "/features",
      indexable: true,
    },
    sitemap: { priority: 0.85, changeFrequency: "weekly" },
    aiContext: {
      summary: "Marketing index of all OSTRATA product features organized by pillar.",
      productRefs: ["getting-started", "operations-overview"],
    },
  },
];

const FEATURE_PAGES_REGISTRY: SitePageRegistryEntry[] = [
  featureEntry(
    "operations",
    "Operations",
    "Operations — Chat-First CRM with Pilot | OSTRATA",
    "Create, search, update, and link records from Operations chat. Slash commands and plain language, schema-aware tool calls.",
    "Operations is the main chat interface where Pilot creates, searches, updates, and links CRM records.",
    ["operations-overview", "operations-commands"],
  ),
  featureEntry(
    "views",
    "Live Views",
    "Live Views — Tables, Kanban, and Dashboards | OSTRATA",
    "Pin AI-generated tables, kanban boards, and charts from Operations. Share live views from the Views hub.",
    "Live Views are AI-generated mini-apps over workspace data, pinned from Operations.",
    ["views-overview", "/view"],
  ),
  featureEntry(
    "dashboards",
    "Dashboards",
    "Dashboards — Editable Grid Layouts over CRM Data | OSTRATA",
    "Build tabbed grid layouts with charts, embedded Standard views, iframes, and rich text. Distinct from AI Live Views.",
    "Dashboards are editable page layouts in Standard Views with chart and widget builders over CRM objects.",
    ["views-dashboards-overview", "views-standard-overview"],
  ),
  featureEntry(
    "notes",
    "Record notes",
    "Record Notes — Timeline on Every CRM Record | OSTRATA",
    "Plain-text notes on every CRM record. Open Notes next to Attachments. Same access as the record — open to read, edit to add or delete.",
    "Leave notes on any CRM record. Newest first, with your name or System for meeting recaps.",
    ["operations-notes"],
  ),
  featureEntry(
    "schema",
    "Schema",
    "Custom CRM Schema — Objects and Fields | OSTRATA",
    "Define custom objects and fields — lookups, currency, selects, attachments. No rigid vendor data model.",
    "Setup objects and fields define the workspace CRM schema.",
    ["crm-objects-and-records", "setup-objects"],
  ),
  featureEntry(
    "permissions",
    "Permissions",
    "Permission Profiles for CRM Access | OSTRATA",
    "Control object and field access per teammate with permission profiles. Pilot enforces profiles on every action.",
    "Permission profiles gate which objects and fields each member can access.",
    ["setup-permissions"],
  ),
  featureEntry(
    "integrations",
    "Integrations",
    "Google and Telegram Integrations | OSTRATA",
    "Connect Google Drive, Calendar, Gmail, and Telegram. Workspace and personal scopes for docs, schedules, and mobile.",
    "Integrations include Google Drive, personal Calendar and Gmail, and Telegram.",
    ["integrations-overview", "integrations-google", "integrations-telegram", "personal-mcp"],
  ),
  featureEntry(
    "mcp",
    "MCP",
    "Connect Claude to Your CRM — Personal MCP | OSTRATA",
    "Member-owned omk_ keys from Personal space → MCP. Remote MCP at /api/mcp for Claude Code, Claude Desktop, and Cursor.",
    "Personal MCP connects external AI tools to CRM data within each member's permission profile.",
    ["personal-mcp"],
  ),
  featureEntry(
    "api",
    "REST API",
    "REST API — Scoped Keys and /api/v1 | OSTRATA",
    "Issue permission-profile API keys. Bearer auth for objects, fields, and records—secured like member access.",
    "REST API v1 with scoped Bearer keys for programmatic CRM access.",
    ["setup-api"],
  ),
  featureEntry(
    "workspaces",
    "Workspaces",
    "Multi-Tenant Workspaces with RLS | OSTRATA",
    "Tenant-isolated workspaces with invites, join codes, and approvals. One platform, many teams.",
    "Workspaces are tenant-isolated organizations with member invites and join codes.",
    ["setup-members", "getting-started"],
  ),
  featureEntry(
    "data-residency",
    "Data residency",
    "EU Data Residency — Hosted in Europe | OSTRATA",
    "Workspace data hosted in the European Union. OSTRATA is built and operated from Paris, France, with tenant isolation and GDPR-aligned practices.",
    "Feature: EU data residency, French operator, workspace isolation on European infrastructure.",
    [],
  ),
  featureEntry(
    "ai-and-agents",
    "AI and Agents",
    "AI and Agents — Batch AI Field Generation | OSTRATA",
    "Run background jobs to fill AI field (Long text) and AI field (Score) columns across hundreds of records after import or schema changes.",
    "Setup AI and Agents batch-generates AI field values with date filters and missing/failed modes.",
    ["setup-ai-and-agents"],
  ),
  featureEntry(
    "web-forms",
    "Web Forms",
    "Web Forms — Embeddable Lead Capture | OSTRATA",
    "Publish embeddable forms for your site. Submissions map to your CRM objects without manual re-entry.",
    "Web forms capture leads and create CRM records from public embeddable forms.",
    ["setup-forms"],
  ),
  featureEntry(
    "webhooks",
    "Webhooks",
    "Webhooks — Outbound Events and Inbound Endpoints | OSTRATA",
    "Push CRM events to external systems and accept inbound JSON payloads with scoped whk_ tokens.",
    "Webhooks support outbound record events and inbound endpoints for automation.",
    ["setup-webhooks"],
  ),
  featureEntry(
    "data-export",
    "Data Export",
    "Data Export — On-Demand and Scheduled CSV | OSTRATA",
    "Export workspace objects to CSV ZIP files on demand or on a recurring schedule.",
    "Data export delivers CSV ZIP downloads per object on demand or scheduled.",
    ["setup-export"],
  ),
  featureEntry(
    "data-import",
    "Data Import",
    "Data Import — Bulk CSV and Excel Migration | OSTRATA",
    "Upload CSV or Excel, map columns, handle duplicates, validate, then import into your workspace schema.",
    "Bulk data import with column mapping, related records, and duplicate handling.",
    ["setup-import"],
  ),
  featureEntry(
    "french-registry",
    "French Registry",
    "French Registry Enrichment — SIREN and SIRET | OSTRATA",
    "Enrich company records from INSEE and BODACC via SIREN lookup in Operations and Integrations.",
    "French Registry integration enriches company records from official French business data.",
    ["integrations-registry"],
  ),
];

const USE_CASE_PAGES_REGISTRY: SitePageRegistryEntry[] = [
  buildUseCaseEntry(
    "manage-deal-pipeline",
    "Manage deal pipeline",
    "Manage Your Deal Pipeline Day to Day | OSTRATA",
    "Keep stages, value, and next steps current through Operations chat so forecast meetings start with trusted data.",
    "Use case: sales teams tracking deals from first touch to close.",
    ["operations-overview", "crm-objects-and-records", "/view"],
  ),
  buildUseCaseEntry(
    "log-calls-and-follow-ups",
    "Log calls and follow-ups",
    "Log Calls and Follow-Ups Without Forms | OSTRATA",
    "Capture call outcomes and next steps in Operations right after each conversation so records stay fresh.",
    "Use case: reps logging customer touchpoints immediately after calls.",
    ["operations-overview", "operations-commands", "/create"],
  ),
  buildUseCaseEntry(
    "run-weekly-pipeline-review",
    "Run weekly pipeline review",
    "Run a Weekly Pipeline Review Your Team Trusts | OSTRATA",
    "Pin Live Views for standup, fix stale data in Operations during the meeting, and reuse the same format every week.",
    "Use case: weekly sales standups and pipeline reviews.",
    ["views-overview", "/view"],
  ),
  buildUseCaseEntry(
    "hand-off-deals-safely",
    "Hand off deals safely",
    "Hand Off Won Deals to Customer Success | OSTRATA",
    "Transfer ownership with linked records, notes, and permission profiles so CS inherits full context.",
    "Use case: sales-to-success handoffs without losing customer history.",
    ["setup-permissions", "crm-objects-and-records"],
  ),
  buildUseCaseEntry(
    "prep-for-customer-meetings",
    "Prep for customer meetings",
    "Prep for Customer Meetings with CRM Context | OSTRATA",
    "Pull deal stage, contacts, and notes before a call. Connect Calendar and Drive when you need more reach.",
    "Use case: reps preparing for customer calls and demos.",
    ["integrations-google", "operations-overview"],
  ),
  buildUseCaseEntry(
    "onboard-new-hires",
    "Onboard new hires",
    "Onboard New Sales Hires to Your CRM | OSTRATA",
    "Invites, join codes, and role-scoped permission profiles get new reps logging deals in Operations from day one.",
    "Use case: onboarding new teammates to workspace CRM workflows.",
    ["setup-members", "getting-started"],
  ),
  buildUseCaseEntry(
    "sync-external-systems",
    "Sync external systems",
    "Bidirectional CRM Sync with Billing and ERP | OSTRATA",
    "Connect NetSuite, Stripe, or custom apps via scoped API keys—push deal closes outbound and PATCH records when status changes.",
    "Use case: bidirectional sync between OSTRATA and external billing, ERP, or ETL systems.",
    ["setup-api"],
  ),
  buildUseCaseEntry(
    "capture-leads-with-forms",
    "Capture leads with forms",
    "Capture Website Leads with Embeddable Forms | OSTRATA",
    "Embed web forms on your site and route submissions into CRM records while interest is still warm.",
    "Use case: marketing teams capturing inbound leads via embeddable web forms.",
    ["setup-forms"],
  ),
  buildUseCaseEntry(
    "send-emails-from-operations",
    "Send emails from Operations",
    "Send Gmail Follow-Ups from Operations | OSTRATA",
    "Compose emails from record context in Operations with Gmail and AI-assisted drafts.",
    "Use case: reps sending follow-up emails without leaving the CRM thread.",
    ["operations-email-compose", "integrations-google"],
  ),
  buildUseCaseEntry(
    "enrich-company-records",
    "Enrich company records",
    "Enrich B2B Company Records from French Registry | OSTRATA",
    "Look up SIREN or company name in Operations and apply official INSEE fields with approval gates.",
    "Use case: EU B2B teams enriching company records from French registry data.",
    ["integrations-registry"],
  ),
];

const VERTICAL_PAGES_REGISTRY: SitePageRegistryEntry[] = [
  verticalEntry(
    "startups",
    "Startups",
    "CRM for Founders Still Running Sales | OSTRATA",
    "Log demos and deals before you have a playbook. Operations-first CRM that grows when you hire your first AE.",
    "Vertical: early-stage startups with founder-led sales and no RevOps yet.",
    ["getting-started", "operations-overview"],
  ),
  verticalEntry(
    "small-business",
    "Small business",
    "CRM for Small Teams Without a CRM Admin | OSTRATA",
    "Owner-led pipeline, weekly reviews, and role-based access—without enterprise seats or a full-time admin.",
    "Vertical: small businesses with a handful of staff sharing one customer pipeline.",
    ["getting-started", "crm-objects-and-records", "views-overview"],
  ),
  verticalEntry(
    "freelancers",
    "Freelancers",
    "CRM for Freelancers — Clients, Projects, Quotes | OSTRATA",
    "Solo client work without enterprise overhead. Clients, projects, product catalog, and quotes in one chat-first workspace.",
    "Vertical: freelancers and solo operators managing clients, projects, and quotes.",
    ["getting-started", "setup-objects", "operations-overview"],
  ),
];

function marketingPagesForType(type: MarketingPageType): Record<string, MarketingPageContent> {
  switch (type) {
    case "feature":
      return FEATURE_PAGES;
    case "use-case":
      return USE_CASE_PAGES;
    case "vertical":
      return VERTICAL_PAGES;
    default:
      return {};
  }
}

function registryEntryFromMarketingContent(
  key: MarketingContentKey,
  type: MarketingPageType,
  content: MarketingPageContent,
): SitePageRegistryEntry {
  const path = buildMarketingLocalizedPath(key, "en");
  const title = `${content.headline} | OSTRATA`;
  const priority = type === "feature" ? 0.8 : type === "use-case" ? 0.75 : 0.7;

  return {
    path,
    type,
    label: content.kicker,
    seo: {
      title,
      description: content.lede,
      ogTitle: title,
      ogDescription: content.lede,
      canonicalPath: path,
      indexable: true,
    },
    sitemap: { priority, changeFrequency: "weekly" },
    aiContext: {
      summary: content.lede,
      productRefs: content.productRefs,
    },
  };
}

/** Append marketing pages that exist in content + slug map but lack explicit registry rows. */
function appendMissingMarketingRegistryEntries(
  entries: SitePageRegistryEntry[],
): SitePageRegistryEntry[] {
  const byPath = new Set(entries.map((entry) => entry.path));
  const merged = [...entries];

  for (const type of ["feature", "use-case", "vertical"] as const) {
    for (const key of listMarketingCanonicalKeys(type)) {
      const path = buildMarketingLocalizedPath(key, "en");
      if (byPath.has(path)) continue;

      const content = marketingPagesForType(type)[key];
      if (!content) continue;

      merged.push(registryEntryFromMarketingContent(key, type, content));
      byPath.add(path);
    }
  }

  return merged;
}

const BASE_SITE_PAGE_REGISTRY: SitePageRegistryEntry[] = [
  ...STATIC_PAGES,
  ...FEATURE_PAGES_REGISTRY,
  ...USE_CASE_PAGES_REGISTRY,
  ...VERTICAL_PAGES_REGISTRY,
];

export const SITE_PAGE_REGISTRY: SitePageRegistryEntry[] =
  appendMissingMarketingRegistryEntries(BASE_SITE_PAGE_REGISTRY);

export function listMissingMarketingRegistryPaths(): string[] {
  const covered = new Set(BASE_SITE_PAGE_REGISTRY.map((entry) => entry.path));
  const missing: string[] = [];

  for (const type of ["feature", "use-case", "vertical"] as const) {
    for (const key of listMarketingCanonicalKeys(type)) {
      const path = buildMarketingLocalizedPath(key, "en");
      if (covered.has(path)) continue;
      if (!marketingPagesForType(type)[key]) {
        missing.push(path);
      }
    }
  }

  return missing.sort();
}

const REGISTRY_BY_PATH = new Map(SITE_PAGE_REGISTRY.map((entry) => [entry.path, entry]));

export function getSitePageRegistryEntry(path: string): SitePageRegistryEntry | null {
  return REGISTRY_BY_PATH.get(path) ?? null;
}

export function listSitePagePaths(): string[] {
  return SITE_PAGE_REGISTRY.map((e) => e.path);
}

export function listFeaturePaths(): string[] {
  return FEATURE_SLUGS.map((slug) => `/features/${slug}`);
}

export function listUseCasePaths(): string[] {
  return USE_CASE_SLUGS.map((slug) => `/use-cases/${slug}`);
}

export function listVerticalPaths(): string[] {
  return VERTICAL_SLUGS.map((slug) => `/verticals/${slug}`);
}
