import type { HelpGuideSection } from "@/lib/help/types";
import { HELP_CLAUDE_CUSTOM_CONNECTOR_IMAGE } from "@/lib/help/constants";

export function getPersonalSections(): HelpGuideSection[] {
  return [
    {
      id: "personal-settings",
      title: "Personal settings",
      keywords: [
        "personal",
        "settings",
        "profile",
        "name",
        "email",
        "password",
        "timezone",
        "avatar",
      ],
      paragraphs: ["Your profile, sign-in details, and timezone for this workspace."],
      guideBlocks: [
        {
          title: "What this page is for",
          paragraphs: [
            "Personal settings belong to you — not the workspace. Changes here affect how you appear to teammates and how timestamps display for you.",
          ],
        },
        {
          title: "Profile photo",
          listItems: [
            "Upload or remove your avatar — shown in Operations and member lists",
            "If you signed in with Google, your OAuth profile picture may already be used",
            "Avatar is per workspace membership, not global across all OSTRATA accounts",
          ],
        },
        {
          title: "Name & contact",
          listItems: [
            "First and last name — visible to workspace admins and in shared threads",
            "Phone — optional; stored on your membership profile",
            "Email — your sign-in address; changing it may require confirmation in a future release",
          ],
        },
        {
          title: "Timezone",
          listItems: [
            "Used for displaying dates and times in Operations and record cards",
            "Defaults to your browser timezone when not set",
            "Does not change workspace-wide settings or other members’ timezones",
          ],
        },
        {
          title: "Password",
          listItems: [
            "Shown only when your account uses email/password sign-in",
            "Enter current password before setting a new one",
            "OAuth-only accounts (e.g. Google) manage passwords through that provider",
          ],
          tip: "For Google Calendar, Gmail, and Telegram, use Personal space → Connect — not this page.",
        },
        {
          title: "Guest badge",
          paragraphs: [
            "If you have no seat in this workspace, a Guest badge shows here. Ask a workspace admin to assign you a seat for full access.",
          ],
        },
      ],
    },
    {
      id: "personal-connect",
      title: "Connect",
      keywords: ["personal", "connect", "calendar", "gmail", "telegram", "my account", "guest", "seat"],
      paragraphs: ["Link your personal Google and Telegram accounts to Pilot."],
      guideBlocks: [
        {
          title: "What this page is for",
          paragraphs: [
            "Personal connections belong to you — not the whole workspace. Pilot uses them in your Operations threads and Telegram chats only.",
          ],
          listItems: [
            "Gmail, Google Calendar, and Outlook — connect for scheduling and mail",
            "Telegram — link your account after an admin enables the workspace bot",
          ],
          tip: "Guests (no assigned seat) cannot connect personal integrations. Free seats allow 1 email (Gmail or Outlook), 1 Calendar, and 1 Drive; a second account of any of these needs PRO. Ask a workspace admin to assign you a seat.",
        },
        {
          title: "Gmail, Calendar & Outlook",
          listItems: [
            "Connect — sign in with your Google or Microsoft account",
            "Multiple accounts on PRO — set a primary for send and write actions",
            "Calendar — Pilot checks availability and schedules on your behalf",
            "Gmail — Pilot searches and sends mail from your connected inbox",
            "Previous Google links were disconnected — reconnect once under this page",
          ],
        },
        {
          title: "Telegram",
          listItems: [
            "Requires workspace admin to enable Telegram in Setup → Integrations first",
            "Connect — opens deep link to the workspace bot; tap Start to finish",
            "Disconnect — removes Pilot access from your Telegram account",
          ],
        },
        {
          title: "Privacy",
          listItems: [
            "Other workspace members cannot see your personal tokens",
            "Workspace Google Drive is separate — admin connects it in Setup → Integrations → Google",
          ],
          tip: "Personal Gmail access does not include Google Drive.",
        },
      ],
      relatedLinks: [
        { label: "Connect AI tools (MCP)", href: "#personal-mcp" },
        { label: "Google integrations", href: "#integrations-google" },
        { label: "Telegram", href: "#integrations-telegram" },
      ],
    },
    {
      id: "personal-mcp",
      title: "Connect AI tools (MCP)",
      keywords: [
        "mcp",
        "claude",
        "claude desktop",
        "claude code",
        "cursor",
        "omk",
        "connect ai",
        "model context protocol",
        "chatgpt",
      ],
      paragraphs: [
        "Connect Claude, Cursor, or other MCP clients to read and write CRM data within your permission profile. MCP requires a paid or platform (PRO) seat assigned to you.",
      ],
      guideBlocks: [
        {
          title: "What this page is for",
          paragraphs: [
            "Create and manage personal MCP connections so Claude, Cursor, and other AI tools can read and write CRM data within your permission profile.",
            "Each member has their own omk_ keys — separate from admin REST API keys (osk_) on Setup → API. Both MCP and REST API keys need a PRO seat for the key owner.",
            "If you are on a free seat, upgrade to PRO (or ask an admin to assign you a paid seat) before creating a connection.",
          ],
        },
        {
          title: "What MCP does",
          paragraphs: [
            "MCP (Model Context Protocol) lets external AI tools call OSTRATA on your behalf — search records, create contacts, update deals — with the same object and field access you have in Operations.",
          ],
        },
        {
          title: "Step 1 — Create a connection",
          listItems: [
            "Open Personal space → MCP",
            "Name your connector and create a connection",
            "Copy the omk_ secret and OAuth Client ID + Secret immediately — OSTRATA cannot show them again",
            "Store credentials in a password manager — never paste them into chat",
          ],
        },
        {
          title: "Step 2 — Server URL",
          listItems: [
            "Use https://YOUR_APP/api/mcp (HTTPS required in production)",
            "Copy the URL from the MCP page — it matches your current workspace host",
          ],
        },
        {
          title: "Step 3 — Claude (custom connector)",
          listItems: [
            "Claude: Settings → Connectors → Add custom connector",
            "Name — connector name from Step 1 (e.g. OSTRATA)",
            "Remote MCP server URL — copy from Step 2",
            "Advanced settings — OAuth Client ID and OAuth Client Secret from Step 1",
            "When Claude connects, sign in with the OSTRATA account that created this connection",
          ],
          image: {
            src: HELP_CLAUDE_CUSTOM_CONNECTOR_IMAGE,
            alt: "Claude Add custom connector dialog with Name, Remote MCP server URL, and OAuth fields in Advanced settings",
          },
        },
        {
          title: "Claude Code or Cursor",
          listItems: [
            "Claude Code — terminal command with Bearer omk_ key (Claude Code tab)",
            "Cursor — JSON config with Authorization header and omk_ key",
          ],
          tip: "Claude Desktop/web uses OAuth credentials. Claude Code and Cursor use the omk_ key directly.",
        },
        {
          title: "Tools",
          listItems: [
            "search_records — text query, structured filters, and pagination (offset + limit, max 50 per page)",
            "count_records — exact SQL COUNT(*) for one object (use for how-many / totals; search is display-capped)",
            "list_objects / describe_object — discover object and field apiNames before searching",
            "add_field — lookup.targetObjectApiName for relations; options [{ label, apiName }] for picklists",
            "list_notes / query_notes / create_note / delete_note — record notes timeline (create_note with source=system for notetakers)",
          ],
        },
        {
          title: "Security",
          listItems: [
            "Revoke a connection immediately if the key is exposed",
            "MCP keys inherit your current permission profile — profile changes apply on the next request",
            "omk_ keys work only on /api/mcp; admin osk_ keys work only on /api/v1",
          ],
        },
        {
          title: "Troubleshooting",
          listItems: [
            "401 — check Bearer prefix, key not revoked, and HTTPS URL",
            "Wrong workspace data — confirm you used the production URL for your workspace",
            "Claude Desktop not connecting — confirm name and URL match Step 1 and Step 2",
            "Import tools unavailable — bulk import requires a workspace-admin permission profile",
          ],
        },
      ],
      relatedLinks: [
        { label: "MCP documentation", href: "/docs/api#mcp-overview" },
        { label: "Personal Connect", href: "#personal-connect" },
      ],
    },
  ];
}
