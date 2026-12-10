import type { HelpGuideSection } from "@/lib/help/types";

export function getIntegrationsSections(): HelpGuideSection[] {
  return [
    {
      id: "integrations-overview",
      title: "Integrations",
      keywords: ["integrations", "connect", "google", "telegram", "oauth"],
      paragraphs: ["Connect external services to extend Pilot."],
      guideBlocks: [
        {
          title: "What this page is for",
          paragraphs: [
            "Choose which integrations to configure for this workspace. Each card opens a dedicated setup page.",
          ],
        },
        {
          title: "Available integrations",
          listItems: [
            "Google — workspace Drive (admin) plus personal Calendar & Gmail (each member)",
            "Telegram — workspace bot enablement, then per-member account linking",
            "French registry — on-demand SIREN enrichment and BODACC for Companies (admin enables)",
            "MCP — members connect Claude or Cursor from Personal space → MCP (personal omk_ keys; requires a PRO seat for that member)",
            "Webhooks — outbound CRM events and inbound JSON endpoints (Setup → Webhooks); pairs well with automation tools (e.g. n8n)",
          ],
        },
        {
          title: "Workspace vs personal",
          listItems: [
            "Workspace — admin connects once; applies to all members (Google Drive, Telegram enable)",
            "Personal — each member connects under Personal space → Connect (Calendar, Gmail, Telegram) or Personal space → MCP (AI tools)",
          ],
          tip: "Open the integration card for step-by-step instructions specific to that service.",
        },
      ],
      relatedLinks: [{ label: "Connect Claude (MCP)", href: "#personal-mcp" }],
    },
    {
      id: "integrations-google",
      title: "Google",
      keywords: [
        "google",
        "drive",
        "calendar",
        "google calendar",
        "gmail",
        "oauth",
        "connect",
        "refresh index",
        "index",
        "cooldown",
      ],
      paragraphs: [
        "Connect workspace Google Drive (up to two accounts). Personal Gmail and Calendar are connected separately.",
      ],
      guideBlocks: [
        {
          title: "What this page is for",
          paragraphs: [
            "Authorize Google Drive at the workspace level so Pilot can search files shared with the connected account(s).",
            "Previous Google Drive links were disconnected during the connection upgrade — admins must reconnect Drive here once.",
          ],
        },
        {
          title: "Google Drive (here)",
          listItems: [
            "Connect — admin signs in with a Google account that owns or can access team files",
            "Up to two Drive accounts per workspace — Pilot searches across all connected Drives",
            "Disconnect — revokes that Drive connection for the workspace",
            "Refresh index — manually re-index Drive files for Pilot search (workspace admins)",
          ],
        },
        {
          title: "Drive index refresh (manual)",
          paragraphs: [
            "After Drive is connected, OSTRATA builds a searchable index for Pilot. Admins can trigger a manual refresh from this page.",
            "While indexing is in progress, the refresh button stays visible but cannot be clicked.",
            "After the index is up to date, manual refresh is limited to once per hour. The one-hour window starts when indexing finishes successfully. Use the info icon beside the refresh button to see when the next refresh is allowed.",
            "If indexing fails, you can force a refresh immediately — the hourly limit does not apply after an error.",
          ],
        },
        {
          title: "Calendar & Gmail (not here)",
          listItems: [
            "Configured per member under Personal space → Connect (Gmail, Google Calendar, Outlook)",
            "Pilot uses personal Calendar for scheduling and Gmail for inbox tasks",
            "Personal Gmail does not grant Drive access",
            "After the connection upgrade, members must reconnect personal Google accounts once",
          ],
          tip: "Members can use Calendar and Gmail before Drive is connected, but Drive search requires admin setup on this page.",
        },
      ],
      relatedLinks: [{ label: "Personal Connect", href: "#personal-connect" }],
    },
    {
      id: "integrations-telegram",
      title: "Telegram",
      keywords: ["telegram", "bot", "chat", "link", "webhook"],
      paragraphs: ["Enable Telegram for this workspace."],
      guideBlocks: [
        {
          title: "What this page is for",
          paragraphs: [
            "Turn Telegram on or off for the workspace. Members link their own accounts after you enable it here.",
          ],
        },
        {
          title: "Admin actions",
          listItems: [
            "Enable — allows members to connect Telegram from Personal space → Connect",
            "Disable — blocks new links; existing links stop working",
            "Requires TELEGRAM_BOT_TOKEN and webhook configuration on the server",
          ],
        },
        {
          title: "After enabling",
          listItems: [
            "Each member opens Personal space → Connect → Connect Telegram",
            "They tap Start in the bot chat to finish linking",
            "Bot commands: /new, /history, /help, /guide, /app, /unlink",
          ],
          tip: "If Telegram is disabled here, members cannot link even when the bot is configured globally.",
        },
      ],
    },
    {
      id: "integrations-registry",
      title: "French registry",
      keywords: [
        "registry",
        "siren",
        "siret",
        "bodacc",
        "dirigeant",
        "enrich",
        "recherche entreprises",
        "french company",
      ],
      paragraphs: ["On-demand enrichment for Companies from official French sources."],
      guideBlocks: [
        {
          title: "What this page is for",
          paragraphs: [
            "Enable French registry enrichment for the workspace. When enabled, members can enrich companies from Operations (Pilot), from the Enrich button on a Companies record in Standard views, and admins can enrich from this page.",
            "Creating a new company in Pilot or Standard views offers standard creation or registry-enriched context (INSEE fields only — no BODACC on create).",
            "Disabled by default — no automatic enrichment when creating records without choosing the enriched path.",
          ],
        },
        {
          title: "Data sources",
          listItems: [
            "recherche-entreprises — SIREN, address, legal form, NAF, dirigeants",
            "BODACC — legal announcements stored as pending events until approved",
            "VIES — VAT validation when applicable",
          ],
        },
        {
          title: "Approval & conflicts",
          listItems: [
            "In Operations (Pilot), fields you edited manually are not overwritten — Pilot shows pending diffs",
            "In Standard views, Enrich asks you to confirm, then overwrites mapped registry fields on the company",
            "Approve or dismiss BODACC / pending Pilot diffs from the company record banner or via Pilot follow-up",
            "BODACC data includes DILA / Etalab attribution on display",
          ],
          tip: "Reopen the company record to act on pending registry changes — new registry diffs also appear in the notification bell when delivered as platform or job notifications.",
        },
        {
          title: "Dirigeants import",
          listItems: [
            "List officers from the registry, then import selected dirigeants as Contacts",
            "Natural persons map to first/last name; legal entities use full legal name",
            "Registry contacts never include email or phone",
          ],
        },
      ],
      relatedLinks: [
        { label: "Registry enrichment in Operations", href: "#operations-registry-enrichment" },
        { label: "Enrich from Standard views", href: "#views-standard-registry-enrich" },
      ],
    },
  ];
}
