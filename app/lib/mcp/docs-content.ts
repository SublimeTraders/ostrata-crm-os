import type { ApiDocsGuideSection } from "@/lib/api/v1/docs-content";
import { HELP_CLAUDE_CUSTOM_CONNECTOR_IMAGE } from "@/lib/help/constants";

export const MCP_DOCS_PUBLIC_PATH = "/docs/api#mcp-overview";

export type McpDocsGuideSection = ApiDocsGuideSection;

export type McpDocsToolEntry = {
  name: string;
  description: string;
};

export const MCP_TOOLS: McpDocsToolEntry[] = [
  { name: "list_objects", description: "List visible CRM object types and readable fields." },
  { name: "describe_object", description: "Get one object schema by apiName." },
  { name: "search_records", description: "Search records with query, filters, and offset/limit pagination (display-capped)." },
  { name: "count_records", description: "Exact SQL COUNT(*) for one object — use for how-many / totals instead of search_records." },
  { name: "get_record", description: "Read one record." },
  { name: "create_record", description: "Create a record (created_by = connection owner)." },
  { name: "update_record", description: "Update record fields." },
  { name: "delete_record", description: "Delete a record." },
  { name: "list_related_records", description: "List child records linked via lookups." },
  { name: "create_object", description: "Create a custom object." },
  { name: "update_object", description: "Update object metadata." },
  { name: "delete_object", description: "Delete a custom object." },
  { name: "add_field", description: "Add a field to an object. Lookup: lookup.targetObjectApiName. Select: options [{ label, apiName }]." },
  { name: "update_field", description: "Update a field definition, including picklist options." },
  { name: "remove_field", description: "Remove a field." },
  { name: "list_import_jobs", description: "List bulk import jobs (admin profile)." },
  { name: "create_import_job", description: "Create import job draft." },
  { name: "get_import_job", description: "Get import job detail." },
  { name: "validate_import_job", description: "Validate import mappings." },
  { name: "run_import_job", description: "Execute import job." },
  { name: "list_attachments", description: "List files on a record." },
  { name: "upload_attachment", description: "Upload base64 file to a record." },
  { name: "delete_attachment", description: "Delete an attachment." },
  { name: "list_notes", description: "List notes on a record (newest first)." },
  { name: "query_notes", description: "Search note text, or list all notes on a record when query is omitted and recordId is set." },
  { name: "create_note", description: "Add a note to a record (source=system for notetakers)." },
  { name: "delete_note", description: "Delete a note by id." },
  { name: "draft_email_to_contact", description: "AI draft email to a CRM contact." },
  { name: "send_email", description: "Send email from connection owner's Gmail." },
];

export function getMcpDocsGuideSections(baseUrl: string): McpDocsGuideSection[] {
  const endpoint = `${baseUrl.replace(/\/$/, "")}/api/mcp`;
  return [
    {
      id: "mcp-overview",
      title: "Overview",
      keywords: ["mcp", "claude", "cursor", "model context protocol", "overview", "omk"],
      paragraphs: [
        "OSTRATA exposes a remote MCP server so Claude, Cursor, and other MCP clients can search and update CRM data on your behalf.",
        "Each member creates their own connection from Personal space → MCP. Keys use the omk_ prefix and inherit the member's permission profile — the same boundaries as Operations.",
      ],
    },
    {
      id: "mcp-authentication",
      title: "Authentication",
      keywords: ["mcp", "auth", "oauth", "omk", "bearer", "claude desktop"],
      paragraphs: [
        "Send Authorization: Bearer omk_YOUR_KEY on every MCP request when using Claude Code or Cursor.",
        "Claude Desktop and Claude web use OAuth instead: paste OAuth Client ID and Secret in Advanced settings, then sign in when Claude prompts you. Claude sends OAuth access tokens as Bearer on MCP calls.",
        "Member MCP keys (omk_) work only on /api/mcp. Admin REST integration keys (osk_) work only on /api/v1 — they are separate products.",
      ],
    },
    {
      id: "mcp-claude",
      title: "Claude (custom connector)",
      keywords: ["mcp", "claude", "connector", "oauth", "desktop", "web"],
      paragraphs: [
        "In Claude Desktop or Claude web: Settings → Connectors → Add custom connector. Paste the connector name, server URL, OAuth Client ID, and OAuth Client Secret from Personal space → MCP.",
        "When you connect, Claude opens a browser so you can sign in to OSTRATA. That login ties the session to your workspace member — the same user who created the connection.",
      ],
      image: {
        src: HELP_CLAUDE_CUSTOM_CONNECTOR_IMAGE,
        alt: "Claude Add custom connector dialog with Name, Remote MCP server URL, and OAuth fields in Advanced settings",
      },
      codeBlocks: [
        {
          label: "Example",
          language: "text",
          code: `Name: OSTRATA\nRemote MCP server URL: ${endpoint}\nOAuth Client ID: omc_…\nOAuth Client Secret: ocs_…`,
        },
      ],
    },
    {
      id: "mcp-claude-code",
      title: "Claude Code",
      keywords: ["mcp", "claude code", "cli", "terminal", "omk"],
      paragraphs: ["Native HTTP transport — no proxy required."],
      codeBlocks: [
        {
          language: "bash",
          code: `claude mcp add --transport http ostrata ${endpoint} \\
  --header "Authorization: Bearer omk_YOUR_KEY"`,
        },
      ],
    },
    {
      id: "mcp-cursor",
      title: "Cursor",
      keywords: ["mcp", "cursor", "ide", "omk"],
      codeBlocks: [
        {
          language: "json",
          code: JSON.stringify(
            {
              mcpServers: {
                ostrata: {
                  url: endpoint,
                  headers: { Authorization: "Bearer omk_YOUR_KEY" },
                },
              },
            },
            null,
            2,
          ),
        },
      ],
      paragraphs: ["Add under Cursor Settings → MCP."],
    },
    {
      id: "mcp-tools",
      title: "Tools",
      keywords: ["mcp", "tools", "list_objects", "search_records", "count_records", "records"],
      paragraphs: [
        "Call list_objects first to discover object apiNames and fields. search_records supports query (text search), structured filters like Pilot, and pagination via offset + limit (up to 50 per page). For exact totals use count_records — search is display-capped.",
        "add_field: for lookups pass lookup.targetObjectApiName (flat lookupTargetObjectApiName also works). For picklists pass options with label and apiName (name is a label alias). A select with no options is rejected instead of creating an empty picklist.",
      ],
      listItems: MCP_TOOLS.map((tool) => `${tool.name} — ${tool.description}`),
    },
  ];
}
