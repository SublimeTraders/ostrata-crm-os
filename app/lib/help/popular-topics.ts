export type HelpPopularTopic = {
  id: string;
  title: string;
  description: string;
  keywords: string[];
};

export const HELP_POPULAR_TOPICS: HelpPopularTopic[] = [
  {
    id: "getting-started",
    title: "Getting started",
    description: "New to OSTRATA? Learn the basics of workspaces, Pilot, and navigation.",
    keywords: ["start", "intro", "overview"],
  },
  {
    id: "crm-objects-and-records",
    title: "CRM data model",
    description: "How objects, records, fields, and relationships fit together.",
    keywords: ["crm", "objects", "fields", "relationships", "schema"],
  },
  {
    id: "operations-overview",
    title: "Operations & Pilot",
    description: "Chat with Pilot, use slash commands, and work with CRM records.",
    keywords: ["operations", "pilot", "chat", "commands"],
  },
  {
    id: "views-overview",
    title: "Live views",
    description: "Create dashboards, kanban boards, and reports from your data.",
    keywords: ["views", "dashboard", "kanban", "report"],
  },
  {
    id: "crm-fields-and-types",
    title: "Field types",
    description: "Every column type — text, numbers, lookups, and AI fields.",
    keywords: ["fields", "field types", "picklist", "lookup", "ai field", "schema"],
  },
  {
    id: "setup-ai-and-agents",
    title: "AI and Agents",
    description: "Batch-generate AI Insights and AI Score fields after import.",
    keywords: ["ai", "batch", "ai field", "generate", "import"],
  },
  {
    id: "setup-permissions",
    title: "Permissions",
    description: "Permission profiles, object access, and what members can see.",
    keywords: ["permissions", "access", "profiles"],
  },
  {
    id: "integrations-google",
    title: "Google integrations",
    description: "Connect Drive, Calendar, and Gmail for your workspace.",
    keywords: ["google", "drive", "calendar", "gmail"],
  },
  {
    id: "integrations-registry",
    title: "French registry",
    description: "Enrich Companies from SIREN, dirigeants, and BODACC.",
    keywords: ["registry", "siren", "bodacc", "dirigeant", "enrich"],
  },
  {
    id: "operations-guide-command",
    title: "Using /guide",
    description: "Ask platform how-to questions in Operations without affecting CRM queries.",
    keywords: ["guide", "help", "how to"],
  },
  {
    id: "personal-mcp",
    title: "Connect Claude to your CRM",
    description: "Personal MCP keys for Claude Code, Claude Desktop, and Cursor.",
    keywords: ["mcp", "claude", "cursor", "omk", "connect ai"],
  },
  {
    id: "operations-notes",
    title: "Record notes",
    description: "Timeline on every record — create, expand, delete, System vs user.",
    keywords: ["notes", "timeline", "notetaker", "pièces", "utiliser les notes"],
  },
];

export const HELP_QUICK_SEARCHES = [
  "Field types",
  "Permissions",
  "Live views",
  "Google Calendar",
  "French registry",
  "Slash commands",
  "Invite members",
  "API keys",
] as const;

/** Primary help section for each hero preset pill. */
export const HELP_QUICK_SEARCH_TARGETS: Record<(typeof HELP_QUICK_SEARCHES)[number], string> = {
  "Field types": "crm-fields-and-types",
  Permissions: "setup-permissions",
  "Live views": "views-overview",
  "Google Calendar": "integrations-google",
  "French registry": "integrations-registry",
  "Slash commands": "operations-commands",
  "Invite members": "setup-members",
  "API keys": "setup-api",
};

export function getHelpQuickSearchTarget(term: string): string | undefined {
  return HELP_QUICK_SEARCH_TARGETS[term as (typeof HELP_QUICK_SEARCHES)[number]];
}
