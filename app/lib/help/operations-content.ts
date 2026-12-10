import type { HelpGuideSection } from "@/lib/help/types";

export function getGettingStartedSections(): HelpGuideSection[] {
  return [
    {
      id: "getting-started",
      title: "Getting started with OSTRATA",
      keywords: ["start", "intro", "overview", "workspace", "pilot", "crm", "setup guide", "wizard"],
      paragraphs: [
        "OSTRATA is a CRM workspace where you manage records (contacts, deals, custom objects) and work with Pilot — an AI assistant — in Operations.",
        "Admins configure the data model and access in Setup. Members spend most of their time in Operations (chat) and Views (saved live views).",
        "On first login, a setup guide walks you through the essentials (workspace integrations for admins, personal connections for everyone). Reopen it anytime from the Setup chip next to Help in the top nav.",
        "Use plain language for CRM tasks (search, create, update records). Use /guide when you want to learn how the platform itself works.",
      ],
      listItems: [
        "Operations — chat with Pilot; threads, slash commands, record cards",
        "Views — AI-generated mini-apps over your data",
        "Setup (admin) — objects, fields, permissions, integrations, API keys",
        "Personal space — connect your Calendar, Gmail, and Telegram",
        "Setup guide — checklist + tips; progress chip stays in the nav",
      ],
      relatedLinks: [
        { label: "Objects and records", href: "#crm-objects-and-records" },
        { label: "Fields and field types", href: "#crm-fields-and-types" },
        { label: "Relationships", href: "#crm-relationships" },
        { label: "Operations guide", href: "#operations-overview" },
        { label: "Live views", href: "#views-overview" },
      ],
    },
  ];
}

export function getOperationsSections(): HelpGuideSection[] {
  return [
    {
      id: "operations-overview",
      title: "Operations",
      keywords: ["operations", "chat", "pilot", "thread", "workspace", "guest", "seat", "open", "record card"],
      paragraphs: [
        "Operations is the main chat interface. Each thread keeps your conversation history, record cards, live view links, and drafts.",
        "Ask in plain language or use slash commands. Pilot reads your workspace schema and permission profile before searching or changing data.",
        "Open on a record card switches the viewport to that record in the Standard view overlay when the object is pinned to Operations. Otherwise it focuses the record in the thread.",
      ],
      relatedLinks: [
        { label: "Record notes", href: "#operations-notes" },
        { label: "Slash commands", href: "#operations-commands" },
      ],
      guideBlocks: [
        {
          title: "Guests",
          paragraphs: [
            "Members without an assigned seat are guests. Operations shows a locked overlay for guests — ask a workspace admin to assign you a seat to chat with Pilot.",
          ],
        },
      ],
    },
    {
      id: "operations-commands",
      title: "Slash commands",
      keywords: ["slash", "command", "commands", "slash commands", "/create", "/list", "/find", "/view", "/help", "/guide"],
      paragraphs: [
        "Slash commands are optional shortcuts. Plain language works for the same tasks.",
        "Type / in the composer to see autocomplete. Some commands accept an object name after a space.",
      ],
      listItems: [
        "/create — add a record (or start a create form)",
        "/list — list records for an object with optional filters",
        "/find — search records (natural language also works)",
        "/guide — ask how the platform works (setup, views, integrations)",
        "/help — alias for /guide",
        "Live views — ask in plain language, e.g. “Create a kanban of my deals by stage”",
        "/update and /link — use plain language to change or relate records",
      ],
    },
    {
      id: "operations-create-records",
      title: "Creating and updating records",
      keywords: [
        "create",
        "contact",
        "contacts",
        "deal",
        "deals",
        "record",
        "records",
        "add",
        "new",
        "update",
        "edit",
        "draft",
        "form",
        "field",
        "fields",
      ],
      paragraphs: [
        "Pilot can create and update CRM records from Operations using plain language or slash commands. You need create permission on the object (check with your admin if a create fails).",
        "For a guided empty form, use /create with an object name. For a one-shot create with field values, describe the record in plain language or pass name:value pairs.",
      ],
      listItems: [
        "Plain language: “Create contact name: Sarah Chen email: sarah@acme.com”",
        "Slash command: /create contact name: Sarah Chen email: sarah@acme.com",
        "Empty form: /create contact — Pilot opens a draft you can fill in",
        "Natural phrasing: “Add Annie Moreau as a contact” or “Create a new deal called Q1 Renewal”",
        "Relative dates: “Create a task for tomorrow” — Pilot uses the workspace clock (demain / tomorrow / next Friday), not a guessed year",
        "Updates: describe the change in plain language, e.g. “Update Sarah Chen’s stage to Closed Won”",
        "Pilot maps your words to workspace objects and fields defined in Setup → Objects and Fields",
      ],
      relatedLinks: [
        { label: "Slash commands", href: "#operations-commands" },
        { label: "Objects and records", href: "#crm-objects-and-records" },
        { label: "Fields and field types", href: "#crm-fields-and-types" },
      ],
    },
    {
      id: "operations-guide-command",
      title: "The /guide command",
      keywords: ["guide", "/guide", "how to", "how do i", "platform help", "documentation"],
      paragraphs: [
        "Use /guide (or ask “how do I…?” in plain language) when you want help using OSTRATA — setup, Pilot, views, integrations, permissions, and how to create or find records.",
        "For direct CRM actions with specific values, skip the how-to phrasing: “Create contact name: Sarah Chen email: sarah@acme.com”.",
      ],
      listItems: [
        "/guide — show usage and link to full documentation",
        "/guide how do permissions work?",
        "/guide how do I connect Google Calendar?",
        "/guide what are live views?",
        "/guide how do I invite a member?",
        "/guide how do I create a contact?",
        "Plain language also works: “How do I create a contact?”",
      ],
      relatedLinks: [{ label: "Full documentation", href: "/help" }],
    },
    {
      id: "operations-natural-language",
      title: "Natural language examples",
      keywords: ["examples", "natural language", "prompt", "ask"],
      paragraphs: ["Describe outcomes in plain language. Pilot maps your words to the right object and fields."],
      listItems: [
        "Find contacts created this month",
        "Create contact name: Sarah Chen email: sarah@acme.com",
        "List deals in stage negotiation",
        "Show my calendar for tomorrow",
        "Search Drive for the Q1 proposal",
        "Create a kanban of deals by stage",
        "What's in my inbox from Acme this week?",
      ],
    },
    {
      id: "operations-threads",
      title: "Threads and sharing",
      keywords: ["thread", "share", "new thread", "title", "history"],
      paragraphs: [
        "Personal threads are private. You can share a thread with workspace members; shared threads appear under the Shared tab.",
        "The first message auto-titles a thread unless you rename it manually.",
      ],
      listItems: [
        "New thread — start fresh from the sidebar",
        "Share — invite colleagues to continue the same conversation",
        "Thread memory — Pilot sees prior turns and structured snapshots (lists, drafts, calendar)",
      ],
    },
    {
      id: "operations-integrations-chat",
      title: "Google in Operations",
      keywords: ["google", "calendar", "gmail", "drive", "integrations chat"],
      paragraphs: [
        "Google Drive is connected once per workspace by an admin (Setup → Integrations). All members can ask Pilot to search Drive when connected.",
        "Google Calendar and Gmail are personal — each member connects under Personal space → Connect.",
      ],
      listItems: [
        "Drive — workspace-level; admin connects in Setup (up to two accounts)",
        "Calendar & Gmail — personal connections per member (Personal → Connect)",
        "Personal Gmail does not grant Drive access",
      ],
      relatedLinks: [{ label: "Google integrations", href: "#integrations-google" }],
    },
    {
      id: "operations-registry-enrichment",
      title: "Registry enrichment in Operations",
      keywords: [
        "registry",
        "siren",
        "siret",
        "bodacc",
        "dirigeant",
        "enrich",
        "enrichir",
        "registre",
        "french company",
      ],
      paragraphs: [
        "When an admin enables French registry integration, any member with Companies access can enrich records from plain chat in Operations — English or French.",
      ],
      listItems: [
        "Create a company — “Create company Acme SAS” / « Crée la société Acme SAS » — choose standard creation or registry-enriched context when integration is enabled",
        "Enrich a company — “Enrich Acme France from the registry” / « Enrichis cette société »",
        "Search registry — find matches by name or SIREN before applying to a record",
        "Dirigeants — list officers, then import selected contacts",
        "BODACC — fetch announcements; approve or dismiss pending changes",
        "In Telegram direct chat, tap inline buttons or reply with the option number or SIREN",
        "If integration is disabled, Pilot explains that an admin must enable Setup → Integrations → French registry",
      ],
      relatedLinks: [
        { label: "French registry setup", href: "#integrations-registry" },
        { label: "Enrich from Standard views", href: "#views-standard-registry-enrich" },
      ],
    },
    {
      id: "operations-email-compose",
      title: "Write email with AI",
      keywords: [
        "write email",
        "email compose",
        "draft email",
        "send email",
        "gmail compose",
        "rédiger un email",
        "rédiger un e-mail",
        "envoyer un email",
      ],
      paragraphs: [
        "Ask Pilot to open email compose for a contact in Operations, or use Write email on a Contact or Case record card.",
        "The compose panel opens with the recipient prefilled. Add optional instructions, use ✨ Draft with AI when you want a subject and body from CRM and Gmail context, edit as needed, then click Send. Nothing is sent until you confirm — emails go from your personal Gmail.",
      ],
      listItems: [
        "Natural language: “Write a next steps email to Sarah Chen” opens compose with instructions prefilled",
        "Record card: expand a Contact (or Case with a linked contact) → Write email",
        "Live views: add data-compose-email buttons and call OSTRATA.composeEmail({ contactId })",
        "✨ Draft with AI uses CRM + Gmail thread history when Gmail read access is connected",
        "Send requires Gmail connected with send scope on Personal → Connect",
      ],
      relatedLinks: [{ label: "Google in Operations", href: "#operations-integrations-chat" }],
    },
    {
      id: "operations-notes",
      title: "Record notes",
      keywords: [
        "notes",
        "note",
        "timeline",
        "notetaker",
        "sticky",
        "pièces",
        "attachments",
        "system note",
        "add note",
        "add a note",
        "add a note on a contact",
        "note on a contact",
        "how to use notes",
        "use notes",
        "using notes",
      ],
      paragraphs: [
        "Every CRM record has a notes timeline. Notes are children of the record — like attachments — not a schema field.",
        "On an expanded record in Operations, Notes then Attachments sit on the left under the name (yellow outline), on the same row as Open. Notes opens a left panel; Attachments still opens the right panel. Related lists stay in the meta row.",
      ],
      listItems: [
        "Composer at the top of the panel (if you can update the record) — add a note, no edit after create",
        "Timeline newest first: date, author, first-line preview; expand in place for the full body",
        "Author is the member display name, or System when the note came from a notetaker/integration (source system, or no user)",
        "Delete is available to anyone who can update that object — not author-only",
        "View on the parent object includes reading notes; Update includes create and delete. Guests who can view can read, not write",
        "Pilot can search notes (query_notes) and add notes (create_note). That is not the same as creating a CRM record",
      ],
      relatedLinks: [
        { label: "Standard views overlay", href: "#views-standard-overview" },
        { label: "Permissions", href: "#setup-permissions" },
        { label: "MCP notes tools", href: "#personal-mcp" },
      ],
    },
  ];
}
