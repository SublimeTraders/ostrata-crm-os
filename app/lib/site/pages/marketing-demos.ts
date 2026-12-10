import type { PilotDemoExample } from "@/lib/site/pages/types";
import {
  NEW_FEATURE_DEMOS,
  NEW_USE_CASE_DEMOS,
} from "@/lib/site/pages/content/new-marketing-content";

export const MARKETING_DEMO_CONTACTS = [
  { name: "Sarah Chen", email: "sarah@acme.com", company: "Acme Corp", stage: "Negotiation", added: "3 min ago" },
  { name: "Marcus Torres", email: "m.torres@bridgeco.io", company: "BridgeCo", stage: "Negotiation", added: "2 days ago" },
  { name: "Yuki Nakamura", email: "yuki@tanaka.jp", company: "Tanaka Group", stage: "Negotiation", added: "5 days ago" },
  { name: "Isabel Ferreira", email: "isabel@fortex.pt", company: "Fortex", stage: "Negotiation", added: "1 week ago" },
] as const;

export const FEATURE_DEMOS: Record<string, PilotDemoExample> = {
  operations: {
    prompt: "/create contact name: Sarah Chen email: sarah@acme.com stage: negotiation",
    tool: "upsert_record",
    response: "Contact created — Sarah Chen, Acme Corp, Negotiation.",
  },
  views: {
    prompt: "/view deals by stage — bar chart for this quarter",
    tool: "create_live_view",
    response: "Live view pinned: Deals by stage (Q2). Open it from Views.",
  },
  schema: {
    prompt: "/guide how do I add a custom object for Projects?",
    tool: "help",
    response: "In Setup → Objects, add a new object type and define fields. Pilot reads your schema on the next Operations turn.",
  },
  permissions: {
    prompt: "/guide how do permission profiles work?",
    tool: "help",
    response: "Permission profiles control which objects and fields each member can view or edit. Assign profiles in Setup → Members.",
  },
  integrations: {
    prompt: "/guide how do I connect Google Calendar?",
    tool: "help",
    response: "Each member connects Calendar under Personal space → Connect. Workspace admins connect Google Drive under Setup → Integrations.",
  },
  api: {
    prompt: "/guide how do I create an API key for our billing sync?",
    tool: "help",
    response: "Setup → API keys: name the key, assign a permission profile, copy the secret once. Use Bearer auth on /api/v1.",
  },
  mcp: {
    prompt: "/guide how do I connect Claude to our CRM?",
    tool: "help",
    response:
      "Personal space → MCP: create an omk_ key, copy it once, then add https://YOUR_APP/api/mcp to Claude Code or Cursor. See /docs/api#mcp-overview.",
  },
  workspaces: {
    prompt: "/guide how do I invite a teammate?",
    tool: "help",
    response: "Workspace admins invite members from Setup → Members, or share a join code for self-service requests.",
  },
  "data-residency": {
    prompt: "/guide where is my workspace data stored?",
    tool: "help",
    response: "Workspace data is hosted in the EU. OSTRATA is operated from Paris, France. See the Data residency feature page for details.",
  },
  ...NEW_FEATURE_DEMOS,
};

export const USE_CASE_DEMOS: Record<string, PilotDemoExample> = {
  "manage-deal-pipeline": {
    prompt: "Move the Acme Corp deal to negotiation and set close date to end of month",
    tool: "upsert_record",
    response: "Deal updated — Acme Corp, Negotiation, close date set to month end.",
  },
  "log-calls-and-follow-ups": {
    prompt: "/create contact name: Marcus Torres note: discussed pricing — follow up Friday",
    tool: "upsert_record",
    response: "Contact updated — Marcus Torres, note saved, follow-up Friday.",
  },
  "run-weekly-pipeline-review": {
    prompt: "/view deals by stage — bar chart for this quarter",
    tool: "create_live_view",
    response: "Live view pinned: Deals by stage (this quarter). Open it from Views.",
  },
  "hand-off-deals-safely": {
    prompt: "Link the Acme renewal deal to Sarah Chen and add handoff note for CS kickoff",
    tool: "upsert_record",
    response: "Deal linked to Sarah Chen — handoff note saved for CS kickoff.",
  },
  "prep-for-customer-meetings": {
    prompt: "What deals do we have with Acme Corp and what's their stage?",
    tool: "search_records",
    response: "2 deals — Q2 Expansion (Negotiation), Renewal (Prospect).",
    showContactCards: true,
  },
  "onboard-new-hires": {
    prompt: "/guide how do I invite a new teammate?",
    tool: "help",
    response: "Workspace admins invite from Setup → Members, or share a join code for self-service requests.",
  },
  "sync-external-systems": {
    prompt: "/guide how do we sync closed deals with NetSuite when invoices pay?",
    tool: "help",
    response: "Issue a scoped API key. Your job reads deals on close; payment webhooks PATCH the deal via /api/v1/objects/deals/records/:id.",
  },
  ...NEW_USE_CASE_DEMOS,
};

export const VERTICAL_DEMOS: Record<string, PilotDemoExample> = {
  startups: {
    prompt: "/create contact name: Alex Rivera email: alex@seedco.io stage: lead source: demo",
    tool: "upsert_record",
    response: "Contact created — Alex Rivera, SeedCo, Lead, source Demo.",
  },
  "small-business": {
    prompt: "/view contacts by stage — table for this week's follow-ups",
    tool: "create_live_view",
    response: "Live view pinned: Contacts by stage (this week). Open it from Views.",
  },
  freelancers: {
    prompt: "What open projects and quotes do I have for Park Studio?",
    tool: "search_records",
    response: "2 projects (1 in progress), 1 quote sent — Logo package $2,400.",
    showContactCards: true,
  },
};
