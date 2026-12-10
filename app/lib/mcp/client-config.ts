export type McpClientConfigInput = {
  baseUrl: string;
  connectionName: string;
  /** When true, include omk_ and OAuth secret in output. False after the one-time reveal. */
  revealSecrets: boolean;
  token?: string;
  oauthClientId?: string | null;
  oauthClientSecret?: string;
};

export type McpClientPresetField = {
  label: string;
  value: string;
  /** Info rows are shown as text — not copyable secrets. */
  kind?: "copy" | "info";
};

export type McpClientPreset = {
  id: "claude" | "claude_code" | "cursor";
  label: string;
  content: string;
  fields?: McpClientPresetField[];
  /** Shown when content/fields omit secrets (reference mode). */
  referenceNote?: string;
};

export function buildMcpEndpointUrl(baseUrl: string): string {
  return `${baseUrl.replace(/\/$/, "")}/api/mcp`;
}

export function buildMcpClientPresets(input: McpClientConfigInput): McpClientPreset[] {
  const endpoint = buildMcpEndpointUrl(input.baseUrl);
  const connectorName = input.connectionName.trim().slice(0, 120) || "OSTRATA";
  const oauthClientId = input.oauthClientId ?? null;

  if (input.revealSecrets && input.token && input.oauthClientSecret) {
    return [
      {
        id: "claude",
        label: "Claude",
        content: "",
        fields: [
          { label: "Name", value: connectorName },
          { label: "Remote MCP server URL", value: endpoint },
          { label: "OAuth Client ID", value: oauthClientId ?? "" },
          { label: "OAuth Client Secret", value: input.oauthClientSecret },
        ],
      },
      {
        id: "claude_code",
        label: "Claude Code",
        content: `claude mcp add --transport http ostrata ${endpoint} \\
  --header "Authorization: Bearer ${input.token}"`,
      },
      {
        id: "cursor",
        label: "Cursor",
        content: JSON.stringify(
          {
            mcpServers: {
              ostrata: {
                url: endpoint,
                headers: {
                  Authorization: `Bearer ${input.token}`,
                },
              },
            },
          },
          null,
          2,
        ),
      },
    ];
  }

  const claudeFields: McpClientPresetField[] = [
    { label: "Name", value: connectorName },
    { label: "Remote MCP server URL", value: endpoint },
  ];
  if (oauthClientId) {
    claudeFields.push({ label: "OAuth Client ID", value: oauthClientId });
  }
  claudeFields.push({
    label: "OAuth Client Secret",
    value: "",
    kind: "info",
  });

  return [
    {
      id: "claude",
      label: "Claude",
      content: "",
      fields: claudeFields,
      referenceNote: "oauthSecretHidden",
    },
    {
      id: "claude_code",
      label: "Claude Code",
      content: "",
      referenceNote: "bearerKeyHidden",
    },
    {
      id: "cursor",
      label: "Cursor",
      content: "",
      referenceNote: "bearerKeyHidden",
    },
  ];
}

/** Localized field labels for Claude custom connector copy blocks. */
export function localizeClaudeConnectorFields(
  fields: McpClientPresetField[],
  locale: "en" | "fr",
): McpClientPresetField[] {
  if (locale !== "fr") return fields;
  return fields.map((field) => {
    if (field.label === "Name") {
      return { ...field, label: "Nom" };
    }
    if (field.label === "Remote MCP server URL") {
      return { ...field, label: "URL du serveur MCP distant" };
    }
    return field;
  });
}
