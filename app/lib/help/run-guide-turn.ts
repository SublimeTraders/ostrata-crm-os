import type { AppLocale } from "@/i18n/config";
import { PILOT_FR_RESPONSE_INSTRUCTION } from "@/lib/ai/build-pilot-system-prompt";
import { getAppLocale } from "@/lib/i18n/locale";
import { generateText } from "ai";

import { recordOrganizationAiUsage, usageFromAiSdkResult } from "@/lib/ai/record-ai-usage";
import { checkOrganizationAiCredits, debitOrganizationAiCredits } from "@/lib/ai/ai-credits";
import { formatPilotAiError } from "@/lib/ai/format-pilot-ai-error";
import { hasPilotAiConfigured } from "@/lib/ai/model-router";
import { resolvePresetLanguageModel } from "@/lib/ai/resolve-preset-model";
import {
  pilotCreditsExhaustedMember,
  pilotGuideFooter,
  pilotGuideNotFound,
} from "@/lib/ai/pilot-ui-messages";
import {
  formatGuideAnswerFromSections,
  formatGuideUsageMarkdown,
  formatRetrievedHelpForPrompt,
} from "@/lib/help/format-help-markdown";
import { retrieveHelpContext } from "@/lib/help/retrieve-help-context";
import { isUnhelpfulGuideAnswer } from "@/lib/help/resolve-guide-query";
import { getFreeSeatPoolSize } from "@/lib/billing/platform-billing-plan";
import type { PilotHandlerResult } from "@/lib/operations/pilot-message-handler";
import { createClient } from "@/lib/supabase/server";
import type { WorkspaceMembership } from "@/lib/workspace/membership";
import { DEFAULT_PILOT_NAME, normalizePilotName } from "@/lib/workspace/workspace-branding";

const GUIDE_PROMPT_CHAR_CAP = 8000;

function truncateGuideContext(text: string): string {
  if (text.length <= GUIDE_PROMPT_CHAR_CAP) return text;
  return `${text.slice(0, GUIDE_PROMPT_CHAR_CAP)}\n\n…`;
}

function guideResultFromSections(
  sections: { id: string; title: string; body: string }[],
  locale: AppLocale,
  prefix?: string,
): PilotHandlerResult {
  const body = formatGuideAnswerFromSections(sections);
  if (!body) {
    return {
      content: pilotGuideNotFound(locale),
    };
  }

  return {
    content: [prefix, body, "", pilotGuideFooter(locale)].filter(Boolean).join("\n"),
  };
}

function buildGuideSynthesizeSystemPrompt(pilotName: string, locale: AppLocale): string {
  if (locale === "fr") {
    return `${PILOT_FR_RESPONSE_INSTRUCTION}

Vous êtes ${pilotName}, l'assistant OSTRATA. Répondez aux questions pratiques sur la plateforme en vous basant UNIQUEMENT sur la documentation fournie dans le message utilisateur. Soyez concis et actionnable. Ne dites jamais que la documentation manque. Répondez UNIQUEMENT en français.`;
  }

  return `You are ${pilotName}, the assistant for OSTRATA. Answer platform how-to questions using ONLY the documentation in the user message. Be concise and practical. Never say documentation is missing.`;
}

function buildGuideSynthesizeUserPrompt(
  query: string,
  helpBlock: string,
  locale: AppLocale,
): string {
  if (locale === "fr") {
    return [
      `Question : ${query}`,
      "",
      "Documentation :",
      helpBlock,
      "",
      "Répondez à la question en vous basant uniquement sur la documentation ci-dessus. Répondez en français.",
    ].join("\n");
  }

  return [
    `Question: ${query}`,
    "",
    "Documentation:",
    helpBlock,
    "",
    "Answer the question using only the documentation above.",
  ].join("\n");
}

async function trySynthesizeGuideAnswer(input: {
  query: string;
  pilotName: string;
  model: import("ai").LanguageModel;
  helpBlock: string;
  modelId: string | null;
  qualityPreset?: string | null;
  organizationId: string;
  locale: AppLocale;
}): Promise<string | null> {
  const result = await generateText({
    model: input.model,
    instructions: buildGuideSynthesizeSystemPrompt(input.pilotName, input.locale),
    prompt: buildGuideSynthesizeUserPrompt(input.query, input.helpBlock, input.locale),
    maxOutputTokens: 1200,
    maxRetries: 2,
  });

  await debitOrganizationAiCredits({
    organizationId: input.organizationId,
    callSite: "pilot_guide",
    modelId: input.modelId,
    qualityPreset: input.qualityPreset,
    usage: usageFromAiSdkResult(result),
    promptText: `${input.query}\n${input.helpBlock}`,
    completionText: result.text,
  });

  void recordOrganizationAiUsage({
    organizationId: input.organizationId,
    callSite: "pilot_guide",
    usage: usageFromAiSdkResult(result),
    promptText: input.query,
    completionText: result.text,
    modelId: input.modelId,
  });

  const answer = result.text.trim();
  if (!answer || isUnhelpfulGuideAnswer(answer, input.locale)) {
    return null;
  }

  return answer;
}

export async function runGuideTurn(input: {
  query: string;
  membership: WorkspaceMembership;
  pilotName?: string;
  locale?: AppLocale;
}): Promise<PilotHandlerResult> {
  const locale = input.locale ?? (await getAppLocale());
  const query = input.query.trim();

  if (!query) {
    return { content: formatGuideUsageMarkdown(locale) };
  }

  // /guide returns before runPilotTurn's gate — it needs its own credit gate.
  const credits = await checkOrganizationAiCredits(input.membership.organizationId);
  if (!credits.ok) {
    return {
      content: pilotCreditsExhaustedMember(locale),
      meta: { type: "credits_exhausted" },
    };
  }

  const freeSeatPoolSize = await getFreeSeatPoolSize();
  const retrieved = retrieveHelpContext(query, 8, locale, freeSeatPoolSize);
  const docAnswer = guideResultFromSections(retrieved, locale);

  if (retrieved.length === 0) {
    return docAnswer;
  }

  if (!hasPilotAiConfigured()) {
    return docAnswer;
  }

  const supabase = await createClient();
  const { data: org, error: orgError } = await supabase
    .from("organizations")
    .select("ai_model")
    .eq("id", input.membership.organizationId)
    .maybeSingle();

  if (orgError) {
    console.error("[guide] organizations.ai_model", orgError);
  }

  const pilotName = normalizePilotName(input.pilotName ?? DEFAULT_PILOT_NAME);

  let model;
  let modelId: string | null;
  let qualityPreset: string | null = null;
  try {
    // Guide answers are doc-grounded synthesis — a simple-tier task.
    const resolved = await resolvePresetLanguageModel({
      organizationId: input.membership.organizationId,
      tier: "simple",
      legacyModelId: org?.ai_model ?? null,
    });
    model = resolved.model;
    modelId = resolved.modelId;
    qualityPreset = resolved.preset;
  } catch (err) {
    console.error("[guide] model init", err);
    return docAnswer;
  }

  const helpBlock = truncateGuideContext(
    formatRetrievedHelpForPrompt(retrieved, locale),
  );

  try {
    const synthesized = await trySynthesizeGuideAnswer({
      query,
      pilotName,
      model,
      helpBlock,
      modelId,
      qualityPreset,
      organizationId: input.membership.organizationId,
      locale,
    });

    if (synthesized) {
      return {
        content: `${synthesized}\n\n${pilotGuideFooter(locale)}`,
      };
    }
  } catch (err) {
    console.error("[guide] synthesize", formatPilotAiError(err));
    // Failed synthesis still burned input tokens — debit the estimate.
    await debitOrganizationAiCredits({
      organizationId: input.membership.organizationId,
      callSite: "pilot_guide",
      modelId,
      qualityPreset,
      promptText: `${query}\n${helpBlock}`,
    });
  }

  return docAnswer;
}
