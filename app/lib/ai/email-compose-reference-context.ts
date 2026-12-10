import type { ContactEmailContextSource } from "@/lib/ai/contact-email-context";
import type { AppLocale } from "@/i18n/config";
import { getFreeSeatPoolSize } from "@/lib/billing/platform-billing-plan";
import { retrieveHelpContext } from "@/lib/help/retrieve-help-context";
import { searchWorkspaceGoogleDrive } from "@/lib/integrations/google/google-drive-client";
import { retrieveKnowledgeChunks } from "@/lib/pilot/knowledge/retrieve";

const HELP_BODY_CAP = 1_200;
const DRIVE_EXCERPT_CAP = 400;
const RAG_CHUNK_CAP = 400;
const HELP_LIMIT = 6;
const DRIVE_RAG_LIMIT = 4;

export function buildEmailComposeReferenceQuery(input: {
  instructions?: string;
  contactName?: string;
  sourceRecord?: ContactEmailContextSource;
}): string {
  const parts: string[] = [];
  if (input.instructions?.trim()) {
    parts.push(input.instructions.trim());
  }
  if (input.sourceRecord) {
    parts.push(input.sourceRecord.schemaName);
  }
  if (parts.length === 0 && input.contactName?.trim()) {
    parts.push(input.contactName.trim());
  }
  return parts.join(" ").trim();
}

function trimBody(text: string, max: number): string {
  const normalized = text.replace(/\s+/g, " ").trim();
  if (normalized.length <= max) {
    return normalized;
  }
  return `${normalized.slice(0, max)}…`;
}

export async function retrieveEmailComposeReferenceContext(input: {
  organizationId: string;
  locale: AppLocale;
  instructions?: string;
  contactName?: string;
  sourceRecord?: ContactEmailContextSource;
  driveConnected?: boolean;
}): Promise<string> {
  const query = buildEmailComposeReferenceQuery(input);
  if (!query) {
    return "";
  }

  const sections: string[] = [];

  const freeSeatPoolSize = await getFreeSeatPoolSize();
  const helpSections = retrieveHelpContext(
    query,
    HELP_LIMIT,
    input.locale,
    freeSeatPoolSize,
  );
  if (helpSections.length > 0) {
    const helpLines = helpSections.map(
      (section) => `### ${section.title}\n${trimBody(section.body, HELP_BODY_CAP)}`,
    );
    sections.push(
      input.locale === "fr"
        ? "## Documentation OSTRATA (aide produit)"
        : "## OSTRATA help documentation",
      ...helpLines,
    );
  }

  const driveConnected = input.driveConnected === true;
  const [driveRag, liveDrive] = await Promise.all([
    driveConnected
      ? retrieveKnowledgeChunks({
          organizationId: input.organizationId,
          query,
          limit: DRIVE_RAG_LIMIT,
          source: "drive",
        })
      : Promise.resolve([]),
    driveConnected
      ? searchWorkspaceGoogleDrive({
          organizationId: input.organizationId,
          query,
          maxResults: 4,
        })
      : Promise.resolve({ ok: false as const, error: "Drive not connected" }),
  ]);

  const driveLines: string[] = [];
  if (liveDrive.ok) {
    for (const file of liveDrive.files) {
      const excerpt = file.excerpt?.trim();
      if (!excerpt) {
        driveLines.push(`- **${file.name}**`);
        continue;
      }
      driveLines.push(`- **${file.name}**: ${trimBody(excerpt, DRIVE_EXCERPT_CAP)}`);
    }
  }
  for (const chunk of driveRag) {
    driveLines.push(`- **${chunk.title}**: ${trimBody(chunk.chunkText, RAG_CHUNK_CAP)}`);
  }
  if (driveLines.length > 0) {
    sections.push(
      input.locale === "fr"
        ? "## Documents Google Drive (espace de travail)"
        : "## Google Drive documents (workspace)",
      ...driveLines,
    );
  }

  const knowledge = await retrieveKnowledgeChunks({
    organizationId: input.organizationId,
    query,
    limit: 4,
  });
  const otherKnowledge = knowledge.filter((chunk) => chunk.source !== "drive");
  if (otherKnowledge.length > 0) {
    sections.push(
      input.locale === "fr" ? "## Autres sources indexées" : "## Other indexed sources",
      ...otherKnowledge.map(
        (chunk) => `- ${chunk.title}: ${trimBody(chunk.chunkText, RAG_CHUNK_CAP)}`,
      ),
    );
  }

  if (sections.length === 0) {
    return "";
  }

  const header =
    input.locale === "fr"
      ? "Références pour rédiger l'e-mail. Reprenez les étapes concrètes ci-dessous quand elles répondent à la demande. N'inventez pas de procédure absente de ces sources."
      : "References for drafting the email. Reuse concrete steps below when they answer the request. Do not invent procedures missing from these sources.";

  return [header, "", ...sections].join("\n");
}
