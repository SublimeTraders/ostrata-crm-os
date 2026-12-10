import { formatOperationsHelpMarkdown } from "@/lib/help/format-help-markdown";
import { findSlashCommand } from "@/lib/operations/slash-commands";
import type { PilotMessage, PilotToolCall } from "@/lib/operations/types";

function delay(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function tool(name: string, status: PilotToolCall["status"] = "done"): PilotToolCall {
  return { name, status };
}

function helpText(): string {
  return formatOperationsHelpMarkdown();
}

function parseSlashInput(raw: string): { command: string; args: string } | null {
  const trimmed = raw.trim();
  if (!trimmed.startsWith("/")) return null;
  const body = trimmed.slice(1);
  const space = body.indexOf(" ");
  if (space === -1) return { command: body.toLowerCase(), args: "" };
  return {
    command: body.slice(0, space).toLowerCase(),
    args: body.slice(space + 1).trim(),
  };
}

function inferObject(text: string): string | null {
  const lower = text.toLowerCase();
  if (/\b(contact|person|people)\b/.test(lower)) return "Contacts";
  if (/\b(company|companies|account)\b/.test(lower)) return "Companies";
  if (/\b(deal|deals|opportunity)\b/.test(lower)) return "Deals";
  return null;
}

export async function mockPilotReply(userText: string): Promise<Pick<PilotMessage, "content" | "toolCalls">> {
  await delay(480 + Math.random() * 320);

  const slash = parseSlashInput(userText);

  if (slash) {
    const cmd = findSlashCommand(slash.command);
    if (!cmd) {
      return {
        content: `Unknown command \`/${slash.command}\`. Type **/help** to see what Pilot supports.`,
      };
    }

    if (cmd.id === "help") {
      return { content: helpText() };
    }

    if (cmd.id === "create") {
      const object = inferObject(slash.args || userText) ?? (slash.args || "record");
      return {
        content: `I'll create on **${object}**. Share the field values (name, email, stage, etc.) or describe the record in one sentence.`,
        toolCalls: [tool("resolve_schema"), tool("upsert_record")],
      };
    }

    if (cmd.id === "find") {
      const object = inferObject(slash.args) ?? "records";
      return {
        content: `Searching **${object}** with your filters. Full query execution ships next — for now this confirms the command path.`,
        toolCalls: [tool("resolve_schema"), tool("query_records")],
      };
    }

    if (cmd.id === "update") {
      return {
        content: "Tell me which record to match (email, name, or id) and which fields to change.",
        toolCalls: [tool("query_records"), tool("upsert_record")],
      };
    }

    if (cmd.id === "link") {
      return {
        content: "I'll resolve both records and set the lookup. Paste both sides or describe the relationship.",
        toolCalls: [tool("query_records"), tool("link_records")],
      };
    }

    if (cmd.id === "report") {
      return {
        content: `Report queued for **${slash.args || "workspace"}**. Aggregations will run against your live schema when the API is wired.`,
        toolCalls: [tool("resolve_schema"), tool("aggregate_records")],
      };
    }
  }

  const object = inferObject(userText);
  const looksLikeCreate =
    /\b(add|create|new|insert)\b/i.test(userText) || /\b@[\w.-]+\b/.test(userText);

  if (looksLikeCreate && object) {
    return {
      content: `**${object}** draft ready. Pilot would call \`upsert_record\` with parsed fields — connect the model API to persist.`,
      toolCalls: [tool("resolve_schema"), tool("upsert_record")],
    };
  }

  if (/\b(find|search|show|list|who)\b/i.test(userText)) {
    return {
      content: "I can search your workspace once record APIs are connected. Try **/find contacts stage: Lead** or describe the filter in plain language.",
      toolCalls: [tool("resolve_schema"), tool("query_records")],
    };
  }

  return {
    content:
      "Got it. Pilot will read your schema and run tool calls for creates, updates, and queries. Use **/help** or a slash command to steer intent, or describe the outcome you want.",
  };
}
