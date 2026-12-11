/**
 * OSS stub: MCP demo content removed from public mirror
 * @proprietary
 */
export const mcpDemoContent = {
  servers: [],
  tools: [],
  examples: [],
};

export type McpBridgeScript = {
  id: string;
  title: string;
  calls: Array<unknown>;
};

export type McpCall = {
  tool: string;
  args: Record<string, unknown>;
  result: unknown;
};

export type McpDetailSection = {
  title: string;
  content: string;
};
