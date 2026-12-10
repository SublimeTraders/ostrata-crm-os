import type { WorkspaceContextBundle } from "@/lib/pilot/workspace-context/types";

const MAX_EXCERPT = 320;
const MAX_RAG_CHUNK = 280;

function trimExcerpt(text: string, max: number): string {
  const normalized = text.replace(/\s+/g, " ").trim();
  if (normalized.length <= max) {
    return normalized;
  }
  return `${normalized.slice(0, max)}…`;
}

function isReadableExcerpt(text: string | null | undefined): boolean {
  if (!text?.trim()) {
    return false;
  }
  if (text.includes("%PDF-")) {
    return false;
  }
  const nonPrintable = (text.match(/[\x00-\x08\x0E-\x1F]/g) ?? []).length;
  return nonPrintable / text.length < 0.05;
}

export function formatWorkspaceContextForPrompt(bundle: WorkspaceContextBundle): string {
  const sections: string[] = [
    "## Retrieved workspace context",
    "Use only the facts below. Do not invent records, files, meetings, or emails. Hide empty sources in your reply — do not mention sources that returned nothing.",
    "For PDFs listed without excerpt, use **read_google_drive_file** only when the user asks for document content.",
  ];

  if (bundle.searchQuery) {
    sections.push(`Search focus: **${bundle.searchQuery}**`);
  }

  if (bundle.crm && bundle.crm.summaryLines.length > 0) {
    sections.push("### CRM records", ...bundle.crm.summaryLines.map((line) => `- ${line}`));
  }

  if (bundle.drive) {
    const driveLines: string[] = [];
    for (const file of bundle.drive.files) {
      const parts = [`**${file.name}**`, `file_id=${file.id}`, `mime=${file.mimeType}`];
      if (file.modifiedTime) {
        parts.push(`modified=${file.modifiedTime}`);
      }
      if (file.webViewLink) {
        parts.push(`link=${file.webViewLink}`);
      }
      if (isReadableExcerpt(file.excerpt)) {
        parts.push(`excerpt=${trimExcerpt(file.excerpt!, MAX_EXCERPT)}`);
      } else if (file.mimeType === "application/pdf") {
        parts.push("preview=PDF metadata only — call read_google_drive_file for full text");
      }
      driveLines.push(`- ${parts.join(" | ")}`);
    }

    for (const chunk of bundle.drive.ragChunks) {
      driveLines.push(
        `- **${chunk.title}** (RAG) | source=${chunk.source} | excerpt=${trimExcerpt(chunk.chunkText, MAX_RAG_CHUNK)}`,
      );
    }

    if (driveLines.length > 0) {
      sections.push("### Drive", ...driveLines);
    }
  }

  if (bundle.calendar && bundle.calendar.events.length > 0) {
    sections.push(
      "### Calendar",
      ...bundle.calendar.events.map(
        (event) =>
          `- **${event.title}** · ${event.start}${event.location ? ` · ${event.location}` : ""}`,
      ),
    );
  }

  if (bundle.gmail && bundle.gmail.messages.length > 0) {
    sections.push(
      "### Gmail",
      ...bundle.gmail.messages.map(
        (message) =>
          `- **${message.subject}** · from ${message.from} · ${message.date} · id=${message.id} · ${trimExcerpt(message.snippet, 160)}`,
      ),
    );
  }

  if (sections.length <= 3) {
    return "";
  }

  return sections.join("\n");
}

export const PILOT_WORKSPACE_CONTEXT_RULES = `## Workspace context (retrieved)
- When **[Retrieved workspace context]** is present, answer from that data first.
- Order your mental model: CRM records → Drive files → Calendar → Gmail when synthesizing.
- Do not show raw file bytes or PDF object streams. Link files by name; use read_google_drive_file for PDF content when needed.
- Omit sections with no data — do not tell the user "No Drive files" unless they explicitly asked about Drive.
- If the request is ambiguous, ask one short clarifying question.`;
