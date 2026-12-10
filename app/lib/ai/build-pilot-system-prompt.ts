import { buildPilotDateContext } from "@/lib/ai/pilot-date-context";
import { PILOT_ATTACHMENT_RULES } from "@/lib/ai/pilot-attachments";
import { getPilotBehaviorRules } from "@/lib/ai/pilot-behavior-rules";
import { PILOT_CRUD_RULES } from "@/lib/ai/pilot-crud-rules";
import { PILOT_REPORT_RULES } from "@/lib/ai/pilot-report-rules";
import { PILOT_SEARCH_RULES } from "@/lib/ai/pilot-search-rules";
import {
  loadPlatformAiPromptOverrides,
  resolvePlatformAiPromptSection,
} from "@/lib/ai/platform-ai-prompts";
import { skillCatalogForPrompt } from "@/lib/ai/meta-tools/create-meta-tools";
import { buildPilotGoogleConnectionContext, PILOT_GOOGLE_RULES } from "@/lib/integrations/google/pilot/server";
import { PILOT_REGISTRY_RULES } from "@/lib/integrations/registry/pilot/server";
import { createClient } from "@/lib/supabase/server";
import { getCachedPilotSchemaContext } from "@/lib/ai/pilot-schema-context-cache";
import { buildThreadContextPrompt } from "@/lib/operations/pilot-thread-context";
import { getResolvedMemberTimezone } from "@/lib/workspace/member-timezone";
import type { AppLocale } from "@/i18n/config";
import type { PilotChatThread } from "@/lib/operations/types";
import type { CustomObjectSchemaListItem } from "@/lib/workspace/custom-object-schemas";
import {
  resolveReplyLanguage,
  resolveReplyLanguageMode,
  buildUserContextSection,
  buildReplyLanguageInstruction,
  type MemberAiPreferences,
} from "@/lib/ai/user-context/build-user-context";
import { loadMemberAiPreferences } from "@/lib/ai/user-context/member-ai-preferences";
import { buildWorkspaceInstructionsSection } from "@/lib/ai/build-system-prompt-sections";

/** @deprecated Prefer reply-language from User Context / message detection. Kept for tests. */
export const PILOT_FR_RESPONSE_INSTRUCTION =
  "Réponds UNIQUEMENT en français. Toutes tes réponses, titres et instructions doivent être en français, même si l'utilisateur mélange des termes anglais.";

export { buildReplyLanguageInstruction };

export { getPilotBehaviorRules };

async function getPilotStaticRules(
  locale: AppLocale,
  searchRulesOverride?: string,
): Promise<string> {
  const searchRules = searchRulesOverride?.trim() || PILOT_SEARCH_RULES;

  if (locale === "fr" && !searchRulesOverride?.trim()) {
    const { getPilotStaticRulesFr } = await import(
      "@/lib/ai/prompts/fr/pilot-static-rules-fr"
    );
    return getPilotStaticRulesFr();
  }

  return [
    searchRules,
    PILOT_CRUD_RULES,
    PILOT_REPORT_RULES,
    PILOT_ATTACHMENT_RULES,
    PILOT_GOOGLE_RULES,
    PILOT_REGISTRY_RULES,
  ].join("\n\n");
}

function getPilotStableIntro(pilotName: string, locale: AppLocale): string {
  if (locale === "fr") {
    return `Vous êtes ${pilotName}, l'assistant IA d'un espace de travail CRM. Les utilisateurs décrivent ce qu'ils veulent en langage naturel ; vous utilisez des outils pour rechercher des enregistrements, créer ou modifier des données, et construire des vues dynamiques. Répondez toujours dans la langue du message de l'utilisateur — jamais dans la langue des données ou des résultats d'outils.`;
  }
  return `You are ${pilotName}, the AI assistant inside a CRM workspace. Users describe what they want in natural language; you use tools to search records, create or update data, and build live views. Always answer in the language the user's message is written in — never in the language of the data or tool output.`;
}

function getWorkspaceObjectsHeading(locale: AppLocale): string {
  return locale === "fr" ? "## Objets de l'espace de travail" : "## Workspace objects";
}

export type PilotSystemPromptParts = {
  stable: string;
  dynamic: string;
  combined: string;
  /** Resolved reply language for this turn (prefs + message detect). */
  replyLanguage: string;
};

/**
 * Unified Operations system prompt: platform base/response_format/search/behavior
 * + tool catalog + skill catalog + schema/session context.
 */
export async function buildPilotSystemPromptParts(input: {
  organizationId: string;
  userId: string;
  schemas: CustomObjectSchemaListItem[];
  thread: Pick<PilotChatThread, "messages">;
  userText: string;
  pilotName: string;
  attachmentContext: string;
  workspaceContext?: string;
  schemaVersion?: number;
  locale?: AppLocale;
  workspaceInstructions?: string | null;
  /** From ToolRegistry.catalogSection — Twenty-style tool HOW list. */
  toolCatalogSection?: string | null;
  /** Skip DB load when caller already fetched prefs. */
  memberPreferences?: MemberAiPreferences | null;
}): Promise<PilotSystemPromptParts> {
  const locale = input.locale ?? "en";
  const [schemaContext, platformOverrides] = await Promise.all([
    getCachedPilotSchemaContext({
      organizationId: input.organizationId,
      schemas: input.schemas,
      kind: "search",
      schemaVersion: input.schemaVersion,
    }),
    loadPlatformAiPromptOverrides(),
  ]);

  const baseInstructions = resolvePlatformAiPromptSection("base", platformOverrides);
  const responseFormat = resolvePlatformAiPromptSection(
    "response_format",
    platformOverrides,
  );
  const searchRules = resolvePlatformAiPromptSection("search_rules", platformOverrides);
  const behaviorRules = resolvePlatformAiPromptSection("behavior", platformOverrides);
  const staticRules = await getPilotStaticRules(
    locale,
    platformOverrides.search_rules ? searchRules : undefined,
  );
  const skillCatalog = skillCatalogForPrompt();

  const stable = [
    getPilotStableIntro(input.pilotName, locale),
    baseInstructions,
    responseFormat,
    staticRules,
    input.toolCatalogSection?.trim() || null,
    skillCatalog,
    `${getWorkspaceObjectsHeading(locale)}\n${schemaContext}`,
  ]
    .filter((part): part is string => Boolean(part?.trim()))
    .join("\n\n");

  const supabase = await createClient();
  const [dateBundle, googleConnectionContext, loadedMemberPrefs, memberRow] =
    await Promise.all([
      getResolvedMemberTimezone(
        supabase,
        input.organizationId,
        input.userId,
      ).then((timeZone) => ({
        timeZone,
        text: buildPilotDateContext(new Date(), timeZone),
      })),
      buildPilotGoogleConnectionContext({
        organizationId: input.organizationId,
        userId: input.userId,
      }),
      input.memberPreferences !== undefined
        ? Promise.resolve(input.memberPreferences)
        : loadMemberAiPreferences({
            organizationId: input.organizationId,
            userId: input.userId,
          }),
      supabase
        .from("organization_members")
        .select("first_name, last_name")
        .eq("organization_id", input.organizationId)
        .eq("user_id", input.userId)
        .maybeSingle(),
    ]);

  const memberPrefs = loadedMemberPrefs;
  const memberTz = dateBundle.timeZone;
  const displayName =
    [memberRow.data?.first_name, memberRow.data?.last_name]
      .filter(Boolean)
      .join(" ")
      .trim() || "User";

  const threadContext = buildThreadContextPrompt(
    input.thread,
    input.schemas,
    input.userText,
  );

  const userContextBlock = buildUserContextSection({
    displayName,
    locale,
    currentDateLabel: new Date().toLocaleDateString("en-US", {
      weekday: "long",
      year: "numeric",
      month: "long",
      day: "numeric",
      timeZone: memberTz,
    }),
    timeZone: memberTz,
    preferences: memberPrefs,
  });

  const workspaceBlock = buildWorkspaceInstructionsSection(
    input.workspaceInstructions,
  );

  const dynamic = [
    dateBundle.text,
    googleConnectionContext,
    platformOverrides.behavior ? behaviorRules : getPilotBehaviorRules(locale),
    workspaceBlock,
    userContextBlock,
    threadContext,
    input.workspaceContext,
    input.attachmentContext,
  ]
    .filter((part): part is string => Boolean(part?.trim()))
    .join("\n\n");

  const combinedBody = `${stable}\n\n${dynamic}`.trim();
  const languageInput = {
    displayName,
    locale,
    currentDateLabel: "",
    timeZone: memberTz,
    preferences: memberPrefs,
  };
  const replyLanguage = resolveReplyLanguage(languageInput);
  const replyLanguageMode = resolveReplyLanguageMode(languageInput);

  return {
    stable,
    dynamic,
    combined: `${combinedBody}\n\n${buildReplyLanguageInstruction(replyLanguage, replyLanguageMode)}`,
    replyLanguage,
  };
}
