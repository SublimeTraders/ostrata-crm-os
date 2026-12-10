import type { AppLocale } from "@/i18n/config";
import { PILOT_FR_RESPONSE_INSTRUCTION } from "@/lib/ai/build-pilot-system-prompt";
import type { RecordAiContext } from "@/lib/ai/build-record-ai-context";

export type AiLongTextObjectKind = "company" | "contact" | "deal" | "generic";

export function resolveAiLongTextObjectKind(schemaName: string): AiLongTextObjectKind {
  const normalized = schemaName.trim().toLowerCase();
  if (normalized === "companies" || normalized === "company") return "company";
  if (normalized === "contacts" || normalized === "contact") return "contact";
  if (normalized === "deals" || normalized === "deal") return "deal";
  return "generic";
}

export function buildAiLongTextSystemPrompt(input: {
  locale: AppLocale;
  schemaName: string;
  recordName: string;
}): string {
  const kind = resolveAiLongTextObjectKind(input.schemaName);
  const fr = input.locale === "fr";

  const baseFr = `${PILOT_FR_RESPONSE_INSTRUCTION}

Vous générez un résumé CRM et une prochaine action recommandée pour un enregistrement ${input.schemaName} (« ${input.recordName} »).
Utilisez UNIQUEMENT les faits du contexte fourni. N'inventez pas de données.
Répondez en JSON avec summary (2–4 phrases) et nextAction (1–2 phrases).
Les valeurs summary et nextAction doivent être rédigées en français, même si les champs source sont dans une autre langue.
Incluez les dates pertinentes (création, dernière mise à jour, étapes, dates de clôture).
La section nextAction doit être concrète et orientée action commerciale.`;

  const baseEn = `You generate a CRM summary and next recommended action for a ${input.schemaName} record ("${input.recordName}").
Use ONLY facts from the provided context. Do not invent data.
Respond in JSON with summary (2–4 sentences) and nextAction (1–2 sentences).
Write summary and nextAction in English, even if source fields are in another language.
Include relevant dates (created, last updated, stages, close dates).
The nextAction section must be concrete and sales-oriented.`;

  const kindHintFr: Record<AiLongTextObjectKind, string> = {
    company:
      "Pour une société : mentionnez le pays, la taille, les contacts liés, l'enrichissement registre/BODACC si présent, le contenu public du site web lorsqu'il est fourni, les pièces jointes lorsqu'elles existent, et si le compte est monothread.",
    contact:
      "Pour un contact : mentionnez la société liée, l'étape du cycle de vie, et depuis quand l'étape n'a pas changé.",
    deal:
      "Pour une affaire : mentionnez la société, le montant, l'étape, la date de clôture, et l'engagement récent.",
    generic: "Synthétisez les champs remplis et les enregistrements liés.",
  };

  const kindHintEn: Record<AiLongTextObjectKind, string> = {
    company:
      "For a company: mention country, size, related contacts, registry/BODACC enrichment if present, public website content when provided, attached files when present, and whether the account is single-threaded.",
    contact:
      "For a contact: mention linked company, lifecycle stage, and how long the stage has been unchanged.",
    deal:
      "For a deal: mention company, amount, stage, close date, and recent engagement.",
    generic: "Synthesize filled fields and related records.",
  };

  if (fr) {
    return `${baseFr}\n\n${kindHintFr[kind]}`;
  }
  return `${baseEn}\n\n${kindHintEn[kind]}`;
}

export function buildAiLongTextUserPrompt(context: RecordAiContext): string {
  const sections: string[] = [
    `Record: ${context.schemaName} — ${context.recordName}`,
    `Record ID: ${context.recordId}`,
    `Created: ${context.createdAt}`,
    `Last updated: ${context.updatedAt}`,
    "",
    "## CRM data",
    context.crmPrompt,
  ];

  if (context.dateSignals.length > 0) {
    sections.push("", "## Date signals", ...context.dateSignals.map((line) => `- ${line}`));
  }

  if (context.drivePrompt) {
    sections.push("", "## Drive context", context.drivePrompt);
  }

  if (context.gmailSharedPrompt) {
    sections.push("", "## Gmail (shared — contact/domain search)", context.gmailSharedPrompt);
  }

  if (context.gmailActorPrompt) {
    sections.push("", "## Gmail (actor supplement)", context.gmailActorPrompt);
  }

  if (context.registryPrompt) {
    sections.push("", "## Registry / BODACC", context.registryPrompt);
  }

  if (context.websitePrompt) {
    sections.push("", "## Company website (public page content)", context.websitePrompt);
  }

  if (context.attachmentsPrompt) {
    sections.push("", "## Record attachments", context.attachmentsPrompt);
  }

  if (context.notesPrompt) {
    sections.push("", "## Record notes", context.notesPrompt);
  }

  return sections.join("\n");
}
