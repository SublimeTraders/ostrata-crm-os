import { generateText } from "ai";

import {
  formatContactEmailContextForPrompt,
  type ContactEmailContext,
} from "@/lib/ai/contact-email-context";
import { PILOT_FR_RESPONSE_INSTRUCTION } from "@/lib/ai/build-pilot-system-prompt";
import { formatPilotAiError } from "@/lib/ai/format-pilot-ai-error";
import { hasPilotAiConfigured } from "@/lib/ai/model-router";
import { resolvePresetLanguageModel } from "@/lib/ai/resolve-preset-model";
import { recordOrganizationAiUsage, usageFromAiSdkResult } from "@/lib/ai/record-ai-usage";
import { checkOrganizationAiCredits, debitOrganizationAiCredits } from "@/lib/ai/ai-credits";
import { pilotCreditsExhaustedMember } from "@/lib/ai/pilot-ui-messages";
import type { AppLocale } from "@/i18n/config";

export type GeneratedEmailDraft = {
  subject: string;
  body: string;
};

export async function generateEmailDraft(input: {
  organizationId: string;
  context: ContactEmailContext;
  instructions?: string;
  locale: AppLocale;
  pilotModel: string | null;
  existingSubject?: string;
  existingBody?: string;
  regenerate?: "subject" | "body" | "both";
}): Promise<
  | { ok: true; draft: GeneratedEmailDraft }
  | { ok: false; error: string; notConfigured?: boolean }
> {
  if (!hasPilotAiConfigured()) {
    return { ok: false, error: "Pilot AI is not configured.", notConfigured: true };
  }

  const credits = await checkOrganizationAiCredits(input.organizationId);
  if (!credits.ok) {
    return { ok: false, error: pilotCreditsExhaustedMember(input.locale) };
  }

  let resolved;
  try {
    resolved = await resolvePresetLanguageModel({
      organizationId: input.organizationId,
      tier: "standard",
      legacyModelId: input.pilotModel,
    });
  } catch (err) {
    return {
      ok: false,
      error: formatPilotAiError(err instanceof Error ? err.message : "Model error."),
    };
  }
  const model = resolved.model;

  const contextBlock = formatContactEmailContextForPrompt(input.context, input.locale);
  const instructions = input.instructions?.trim() || "";
  const regenerate = input.regenerate ?? "both";

  const systemEn =
    "You draft professional plain-text CRM outbound emails. The Sender in the context is the CRM user writing the email; the Recipient is who receives it. Always sign and write in the first person as the Sender — never as the Recipient. When prior Gmail messages are provided, match their tone and reference relevant facts from those threads. When OSTRATA help documentation or Google Drive excerpts are provided, include concrete steps and accurate product guidance from those sources — do not tell the recipient to look up docs elsewhere when steps are already in the context. Use ONLY facts from the context. Do not invent deals, dates, email threads, or procedures. Output JSON with keys subject and body (plain text, no markdown). Keep body concise (under 250 words unless instructions ask for more). Do not include an email signature block unless the user asks.";
  const systemFr =
    `${PILOT_FR_RESPONSE_INSTRUCTION}\n\nVous rédigez des e-mails professionnels sortants en texte brut. L'Expéditeur dans le contexte est l'utilisateur CRM ; le Destinataire reçoit l'e-mail. Écrivez toujours à la première personne en tant qu'Expéditeur — jamais comme le Destinataire. Quand des e-mails Gmail antérieurs sont fournis, reprenez leur ton et les faits pertinents. Quand la documentation OSTRATA ou des extraits Google Drive sont fournis, incluez les étapes concrètes et les consignes produit exactes — ne renvoyez pas le destinataire vers la documentation si les étapes sont déjà dans le contexte. Utilisez UNIQUEMENT les faits du contexte. N'inventez pas d'affaires, de dates, de fils e-mail ni de procédures. Répondez en JSON avec subject et body (texte brut, sans markdown).`;

  const system = input.locale === "fr" ? systemFr : systemEn;

  const regenHint =
    regenerate === "subject"
      ? "Regenerate subject only; keep body similar unless context requires change."
      : regenerate === "body"
        ? "Regenerate body only; keep subject unless context requires change."
        : "Generate both subject and body.";

  const prompt = [
    contextBlock,
    instructions ? `\nUser instructions:\n${instructions}` : "",
    input.existingSubject || input.existingBody
      ? `\nCurrent draft:\nSubject: ${input.existingSubject ?? ""}\nBody:\n${input.existingBody ?? ""}`
      : "",
    `\n${regenHint}`,
    '\nReturn ONLY valid JSON: {"subject":"...","body":"..."}',
  ]
    .filter(Boolean)
    .join("\n");

  try {
    const result = await generateText({
      model,
      instructions: system,
      prompt,
    });

    await debitOrganizationAiCredits({
      organizationId: input.organizationId,
      callSite: "email_compose",
      modelId: resolved.modelId,
      qualityPreset: resolved.preset,
      usage: usageFromAiSdkResult(result),
      promptText: `${system}\n\n${prompt}`,
      completionText: result.text,
    });

    void recordOrganizationAiUsage({
      organizationId: input.organizationId,
      callSite: "email_compose",
      usage: usageFromAiSdkResult(result),
      promptText: `${system}\n\n${prompt}`,
      completionText: result.text,
      modelId: resolved.modelId,
      qualityPreset: resolved.preset,
      taskTier: resolved.tier,
    });

    const parsed = parseDraftJson(result.text);
    if (!parsed) {
      return { ok: false, error: "Could not parse email draft from AI response." };
    }

    return { ok: true, draft: parsed };
  } catch (err) {
    // A failed generation still burned input tokens — debit the estimate.
    await debitOrganizationAiCredits({
      organizationId: input.organizationId,
      callSite: "email_compose",
      modelId: resolved.modelId,
      qualityPreset: resolved.preset,
      promptText: `${system}\n\n${prompt}`,
    });
    return {
      ok: false,
      error: formatPilotAiError(err instanceof Error ? err.message : "Draft generation failed."),
    };
  }
}

function parseDraftJson(text: string): GeneratedEmailDraft | null {
  const trimmed = text.trim();
  const jsonMatch = trimmed.match(/\{[\s\S]*\}/);
  if (!jsonMatch) return null;
  try {
    const value = JSON.parse(jsonMatch[0]) as { subject?: string; body?: string };
    const subject = value.subject?.trim() ?? "";
    const body = value.body?.trim() ?? "";
    if (!subject || !body) return null;
    return { subject, body };
  } catch {
    return null;
  }
}
