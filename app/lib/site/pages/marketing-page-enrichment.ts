import type {
  MarketingPageContent,
  MarketingPageMetric,
  MarketingPageSection,
  MarketingPageType,
  MarketingSectionIconId,
} from "@/lib/site/pages/types";
import { NEW_FEATURE_ENRICHMENT } from "@/lib/site/pages/content/new-marketing-content";

type SectionMeta = {
  icon: MarketingSectionIconId;
  subtitle: string;
};

type PageEnrichment = {
  storyTitle: string;
  storySubtitle: string;
  metrics: MarketingPageMetric[];
  sectionMeta: SectionMeta[];
};

const ENRICHMENT: Record<string, PageEnrichment> = {
  "feature:operations": {
    storyTitle: "Work where the thread lives",
    storySubtitle: "One Operations surface for create, search, update, and link.",
    metrics: [
      { value: "40s", label: "Median record update", hint: "Typical chat turn to saved CRM data" },
      { value: "3×", label: "Less form hopping", hint: "Compared with tab-and-field workflows" },
      { value: "100%", label: "Schema-aware turns", hint: "Pilot reads your Setup model each request" },
    ],
    sectionMeta: [
      { icon: "workflow", subtitle: "Throughput" },
      { icon: "commands", subtitle: "Input modes" },
      { icon: "thread", subtitle: "Context" },
      { icon: "schema", subtitle: "Your model" },
      { icon: "shield", subtitle: "Access" },
      { icon: "thread", subtitle: "Notes" },
      { icon: "thread", subtitle: "Threads & email" },
    ],
  },
  "feature:views": {
    storyTitle: "Questions become shared surfaces",
    storySubtitle: "Generate, pin, and reopen Live Views from Operations.",
    metrics: [
      { value: "12%", label: "Forecast lift", hint: "Teams report cleaner pipeline reviews" },
      { value: "0", label: "Weekly CSV exports", hint: "When standups run from pinned views" },
      { value: "<1m", label: "View creation", hint: "From /view or natural language" },
    ],
    sectionMeta: [
      { icon: "chart", subtitle: "Generation" },
      { icon: "pin", subtitle: "Reuse" },
      { icon: "schema", subtitle: "Alignment" },
      { icon: "workflow", subtitle: "Iteration" },
      { icon: "thread", subtitle: "Handoff" },
    ],
  },
  "feature:schema": {
    storyTitle: "Model the business, not the vendor",
    storySubtitle: "Objects and fields in Setup; Operations executes on what you define.",
    metrics: [
      { value: "∞", label: "Custom objects", hint: "Beyond Contacts, Companies, Deals" },
      { value: "1", label: "Source of truth", hint: "Schema and ops share one workspace" },
      { value: "0", label: "Migration tax", hint: "Extend in place as process matures" },
    ],
    sectionMeta: [
      { icon: "schema", subtitle: "Foundation" },
      { icon: "objects", subtitle: "Defaults" },
      { icon: "link", subtitle: "Relationships" },
      { icon: "workflow", subtitle: "Evolution" },
      { icon: "shield", subtitle: "Governance" },
    ],
  },
  "feature:permissions": {
    storyTitle: "Right data for every role",
    storySubtitle: "Profiles gate objects and fields; Pilot enforces on every turn.",
    metrics: [
      { value: "100%", label: "Enforced turns", hint: "Search and write respect profiles" },
      { value: "5min", label: "Profile setup", hint: "Typical first role configuration" },
      { value: "0", label: "Shadow admins", hint: "When access is profile-scoped" },
    ],
    sectionMeta: [
      { icon: "shield", subtitle: "Profiles" },
      { icon: "workflow", subtitle: "Field scope" },
      { icon: "users", subtitle: "Assignment" },
      { icon: "thread", subtitle: "Audit" },
      { icon: "link", subtitle: "Handoffs" },
    ],
  },
  "feature:integrations": {
    storyTitle: "Connect where work already happens",
    storySubtitle: "Google Drive, Calendar, Gmail, and Telegram beside your CRM.",
    metrics: [
      { value: "4", label: "Google surfaces", hint: "Drive, Calendar, Gmail, per-member connect" },
      { value: "2min", label: "Personal connect", hint: "Calendar under Personal space" },
      { value: "TG", label: "Mobile ops", hint: "Telegram bot + member links" },
    ],
    sectionMeta: [
      { icon: "google", subtitle: "Workspace" },
      { icon: "link", subtitle: "Personal" },
      { icon: "commands", subtitle: "Telegram" },
      { icon: "workflow", subtitle: "Context" },
      { icon: "google", subtitle: "Registry & Drive" },
    ],
  },
  "feature:api": {
    storyTitle: "Headless CRM, same governance",
    storySubtitle: "Scoped Bearer keys on /api/v1 — objects, fields, records.",
    metrics: [
      { value: "v1", label: "REST surface", hint: "Objects, fields, records" },
      { value: "osk_", label: "Bearer keys", hint: "Shown once, revoke anytime" },
      { value: "RLS", label: "Enforced access", hint: "Permission profiles on every call" },
    ],
    sectionMeta: [
      { icon: "shield", subtitle: "Keys" },
      { icon: "schema", subtitle: "Endpoints" },
      { icon: "link", subtitle: "Bidirectional" },
      { icon: "workflow", subtitle: "Automation" },
    ],
  },
  "feature:mcp": {
    storyTitle: "Your AI client, your CRM access",
    storySubtitle: "Personal omk_ keys on /api/mcp — Claude, ChatGPT, and more.",
    metrics: [
      { value: "29", label: "MCP tools", hint: "Records, schema, import, attachments, notes" },
      { value: "omk_", label: "Member keys", hint: "Personal space → MCP only" },
      { value: "RLS", label: "Same profile", hint: "Matches Operations permissions" },
    ],
    sectionMeta: [
      { icon: "commands", subtitle: "Personal path" },
      { icon: "shield", subtitle: "Permissions" },
      { icon: "link", subtitle: "Secure setup" },
      { icon: "schema", subtitle: "Tool catalog" },
    ],
  },
  "feature:workspaces": {
    storyTitle: "Tenant isolation, team growth",
    storySubtitle: "Invites, join codes, and approvals on one workspace model.",
    metrics: [
      { value: "1", label: "Workspace truth", hint: "Shared objects, members, permissions" },
      { value: "24h", label: "Invite to first record", hint: "Typical new member onboarding" },
      { value: "RLS", label: "Row isolation", hint: "Tenant boundaries at the database" },
    ],
    sectionMeta: [
      { icon: "users", subtitle: "Members" },
      { icon: "workflow", subtitle: "Join codes" },
      { icon: "shield", subtitle: "Isolation" },
      { icon: "thread", subtitle: "Continuity" },
      { icon: "pin", subtitle: "Scale" },
    ],
  },
  "feature:data-residency": {
    storyTitle: "European hosting, French roots",
    storySubtitle: "Workspace data in the EU. Operated from Paris.",
    metrics: [
      { value: "EU", label: "Primary hosting", hint: "Workspace database and storage" },
      { value: "FR", label: "Operator", hint: "Example Operator, Paris" },
      { value: "RLS", label: "Tenant walls", hint: "Isolation at the database layer" },
    ],
    sectionMeta: [
      { icon: "google", subtitle: "Region" },
      { icon: "shield", subtitle: "Isolation" },
      { icon: "users", subtitle: "Governance" },
      { icon: "link", subtitle: "GDPR" },
    ],
  },
  "use-case:manage-deal-pipeline": {
    storyTitle: "Pipeline honesty, daily",
    storySubtitle: "Stages and values stay current because updating is faster than avoiding it.",
    metrics: [
      { value: "12%", label: "Forecast accuracy", hint: "After moving updates into Operations" },
      { value: "18%", label: "Win rate lift", hint: "Teams with same-day stage logging" },
      { value: "2×", label: "Faster standups", hint: "Pinned views vs. spreadsheet reconciliation" },
    ],
    sectionMeta: [
      { icon: "pipeline", subtitle: "Capture" },
      { icon: "workflow", subtitle: "Stages" },
      { icon: "chart", subtitle: "Forecast" },
    ],
  },
  "use-case:log-calls-and-follow-ups": {
    storyTitle: "Log while it is fresh",
    storySubtitle: "Post-call updates in one Operations message.",
    metrics: [
      { value: "30s", label: "Post-call log", hint: "Note, stage, and next step" },
      { value: "41%", label: "Higher CRM adoption", hint: "When chat replaces end-of-day dumps" },
      { value: "CLV", label: "Context preserved", hint: "Notes survive handoffs and coverage" },
    ],
    sectionMeta: [
      { icon: "phone", subtitle: "Habit" },
      { icon: "commands", subtitle: "Search" },
      { icon: "thread", subtitle: "Handoff" },
    ],
  },
  "use-case:run-weekly-pipeline-review": {
    storyTitle: "Monday, one shared picture",
    storySubtitle: "Live Views for the room; fixes in Operations during the meeting.",
    metrics: [
      { value: "25min", label: "Saved per review", hint: "Less reconciliation, more decisions" },
      { value: "12%", label: "Pipeline accuracy", hint: "When everyone opens the same view" },
      { value: "GTM", label: "Aligned teams", hint: "Sales and leadership on one hub" },
    ],
    sectionMeta: [
      { icon: "calendar", subtitle: "Ritual" },
      { icon: "chart", subtitle: "Decisions" },
    ],
  },
  "use-case:hand-off-deals-safely": {
    storyTitle: "Sales to success, no reset",
    storySubtitle: "Linked records, notes, and scoped access on handoff.",
    metrics: [
      { value: "68%", label: "Fewer repeat asks", hint: "Customers not re-explaining scope" },
      { value: "Retention", label: "Stronger kickoffs", hint: "CS inherits full deal context" },
      { value: "1", label: "Record thread", hint: "Commercial + delivery linked" },
    ],
    sectionMeta: [
      { icon: "handshake", subtitle: "Checklist" },
      { icon: "users", subtitle: "Ownership" },
    ],
  },
  "use-case:prep-for-customer-meetings": {
    storyTitle: "Walk in prepared",
    storySubtitle: "Account snapshot before the calendar ping.",
    metrics: [
      { value: "5min", label: "Prep routine", hint: "Search deals, contacts, last notes" },
      { value: "22%", label: "Higher meeting CSAT", hint: "When reps review record context first" },
      { value: "CLV", label: "Relationship depth", hint: "Multi-thread visibility before calls" },
    ],
    sectionMeta: [
      { icon: "target", subtitle: "Routine" },
      { icon: "google", subtitle: "Reach" },
    ],
  },
  "use-case:onboard-new-hires": {
    storyTitle: "Productive from day one",
    storySubtitle: "Profiles, invites, and Operations as the front door.",
    metrics: [
      { value: "24h", label: "First logged deal", hint: "Typical new rep onboarding" },
      { value: "3×", label: "Faster ramp", hint: "Chat-first vs. admin UI tours" },
      { value: "GTM", label: "Repeatable play", hint: "Same habits managers already use" },
    ],
    sectionMeta: [
      { icon: "users", subtitle: "Access" },
      { icon: "workflow", subtitle: "Growth" },
    ],
  },
  "use-case:sync-external-systems": {
    storyTitle: "CRM meets your stack",
    storySubtitle: "Bidirectional sync with billing, ERP, or custom apps.",
    metrics: [
      { value: "2-way", label: "Sync pattern", hint: "Push closes, pull payment status" },
      { value: "API", label: "No UI required", hint: "Jobs call /api/v1 with scoped keys" },
      { value: "ERP", label: "Example flow", hint: "NetSuite invoice ↔ deal record" },
    ],
    sectionMeta: [
      { icon: "link", subtitle: "Outbound" },
      { icon: "workflow", subtitle: "Inbound" },
      { icon: "shield", subtitle: "Scope" },
    ],
  },
  "vertical:startups": {
    storyTitle: "Founder-led, not founder-only",
    storySubtitle: "Capture deals before the playbook exists.",
    metrics: [
      { value: "0", label: "RevOps hires", hint: "To start logging pipeline in Operations" },
      { value: "1wk", label: "To first live view", hint: "Investor or standup ready" },
      { value: "GTM", label: "Speed", hint: "Schema grows with product-market fit" },
    ],
    sectionMeta: [
      { icon: "rocket", subtitle: "Pre-PMF" },
      { icon: "workflow", subtitle: "Founder day" },
      { icon: "schema", subtitle: "Evolution" },
      { icon: "users", subtitle: "First hire" },
    ],
  },
  "vertical:small-business": {
    storyTitle: "Small team, one pipeline",
    storySubtitle: "Owner-led sales without a full-time CRM admin.",
    metrics: [
      { value: "5", label: "Seats, one truth", hint: "Shared workspace, role profiles" },
      { value: "12%", label: "Revenue visibility", hint: "Cleaner weekly pipeline reviews" },
      { value: "Retention", label: "Service handoffs", hint: "Sales promises on the record" },
    ],
    sectionMeta: [
      { icon: "store", subtitle: "Reality" },
      { icon: "users", subtitle: "Roles" },
      { icon: "calendar", subtitle: "Weekly ritual" },
      { icon: "workflow", subtitle: "Any industry" },
    ],
  },
  "vertical:freelancers": {
    storyTitle: "Solo operator, full picture",
    storySubtitle: "Clients, projects, catalog, and quotes—one workspace.",
    metrics: [
      { value: "1", label: "Seat default", hint: "No enterprise minimum for solos" },
      { value: "4", label: "Core objects", hint: "Clients, projects, products, quotes" },
      { value: "30s", label: "Between calls", hint: "Operations updates, not admin UI" },
    ],
    sectionMeta: [
      { icon: "target", subtitle: "Stack" },
      { icon: "users", subtitle: "Clients" },
      { icon: "objects", subtitle: "Catalog" },
      { icon: "workflow", subtitle: "Subcontractors" },
    ],
  },

  ...NEW_FEATURE_ENRICHMENT,
};

function enrichKey(type: MarketingPageType, slug: string): string {
  return `${type}:${slug}`;
}

export function enrichMarketingPage(page: MarketingPageContent): MarketingPageContent {
  const meta = ENRICHMENT[enrichKey(page.type, page.slug)];
  if (!meta) return page;

  const sections: MarketingPageSection[] = page.sections.map((section, index) => {
    const sm = meta.sectionMeta[index];
    if (!sm) return section;
    return {
      ...section,
      icon: sm.icon,
      subtitle: sm.subtitle,
    };
  });

  return {
    ...page,
    storyTitle: meta.storyTitle,
    storySubtitle: meta.storySubtitle,
    metrics: meta.metrics,
    sections,
  };
}
