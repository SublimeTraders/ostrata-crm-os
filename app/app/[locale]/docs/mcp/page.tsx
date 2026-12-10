"use client";

import { useEffect } from "react";

import { MCP_DOCS_PUBLIC_PATH } from "@/lib/mcp/docs-content";

/** Legacy /docs/mcp → unified developer docs (MCP section). */
export default function LegacyMcpDocsRedirectPage() {
  useEffect(() => {
    window.location.replace(MCP_DOCS_PUBLIC_PATH);
  }, []);

  return null;
}
