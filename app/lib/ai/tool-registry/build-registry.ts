import { jsonSchema, tool, toolSearch, type JSONSchema7, type ToolSet } from "ai";

import {
  ASK_QUESTIONS_TOOL_NAME,
  createAskQuestionsTool,
  createExecuteToolTool,
  createLearnToolsTool,
  createLoadSkillsTool,
  EXECUTE_TOOL_TOOL_NAME,
  LEARN_TOOLS_TOOL_NAME,
  LOAD_SKILLS_TOOL_NAME,
} from "@/lib/ai/meta-tools/create-meta-tools";
import { buildActionToolEntries } from "@/lib/ai/tool-registry/build-action-tools";
import { buildCrmToolEntries } from "@/lib/ai/tool-registry/build-crm-tools";
import { createToolRegistry, PILOT_PRELOADED_TOOL_NAMES } from "@/lib/ai/tool-registry/catalog";
import { applySideEffectsToRunState } from "@/lib/ai/tool-registry/apply-run-state";
import {
  rankDeferredTools,
  toolResultForModel,
} from "@/lib/ai/tool-registry/model-facing";
import type {
  ToolExecuteResult,
  ToolIndexEntry,
  ToolRegistry,
  ToolRegistryContext,
} from "@/lib/ai/tool-registry/types";

/** Model-facing name of the deferred-tool search tool (AI SDK `toolSearch`). */
export const SEARCH_TOOLS_TOOL_NAME = "search_tools";

const SEARCH_TOOLS_MAX_RESULTS = 6;

const META_TOOL_NAMES = new Set([
  LOAD_SKILLS_TOOL_NAME,
  LEARN_TOOLS_TOOL_NAME,
  EXECUTE_TOOL_TOOL_NAME,
  ASK_QUESTIONS_TOOL_NAME,
]);

export async function buildPilotToolRegistry(
  ctx: Pick<
    ToolRegistryContext,
    | "schemas"
    | "canCreate"
    | "canUpdate"
    | "canDelete"
    | "mode"
    | "allowWrites"
    | "organizationId"
    | "userId"
    | "registryEnabled"
  >,
): Promise<ToolRegistry> {
  const allowWrites = ctx.allowWrites ?? ctx.mode === "chat";

  const crm = buildCrmToolEntries(ctx.schemas, {
    canCreate: ctx.canCreate,
    canUpdate: ctx.canUpdate,
    canDelete: ctx.canDelete,
    allowWrites,
  });

  const actions = buildActionToolEntries({
    organizationId: ctx.organizationId,
    userId: ctx.userId,
    registryEnabled: ctx.registryEnabled,
  });

  let composioEntries: ToolIndexEntry[] = [];
  if (ctx.organizationId && ctx.userId) {
    try {
      const { buildComposioPilotToolEntries } = await import(
        "@/lib/integrations/composio/pilot-tools"
      );
      composioEntries = await buildComposioPilotToolEntries({
        organizationId: ctx.organizationId,
        userId: ctx.userId,
      });
    } catch (err) {
      console.error("[buildPilotToolRegistry] composio tools", err);
    }
  }

  return createToolRegistry({
    entries: [...crm, ...actions, ...composioEntries],
    preloadedNames: [...PILOT_PRELOADED_TOOL_NAMES],
  });
}

function entryToAiSdkTool(
  entry: ToolIndexEntry,
  ctx: ToolRegistryContext,
  onRan?: (toolName: string, displayLabel: string) => void,
) {
  return tool({
    description: entry.description,
    inputSchema: entry.modelInputJsonSchema
      ? jsonSchema(entry.modelInputJsonSchema as JSONSchema7)
      : entry.inputSchema,
    ...(entry.deferred ? { deferLoading: true } : {}),
    execute: async (args: unknown) => {
      onRan?.(entry.name, entry.displayLabel);
      const result = await entry.execute(ctx, args);
      applySideEffectsToRunState(ctx, entry.name, result);
      return result;
    },
    toModelOutput: ({ output }) => ({
      type: "json",
      value: toolResultForModel(output as ToolExecuteResult, ctx) as never,
    }),
  });
}

/**
 * AI SDK tools from the shared registry. Every non-deferred entry is a direct
 * tool; deferred integration tools load on demand through `search_tools`.
 */
export function createAgentAiSdkTools(
  registry: ToolRegistry,
  ctx: ToolRegistryContext,
  onRan?: (toolName: string, displayLabel: string) => void,
): ToolSet {
  // AI SDK Tool generics vary per schema — cast once at the boundary.
  const tools: Record<string, unknown> = {
    [LOAD_SKILLS_TOOL_NAME]: createLoadSkillsTool(),
    [ASK_QUESTIONS_TOOL_NAME]: createAskQuestionsTool(ctx),
  };

  let hasDeferred = false;
  for (const [name, entry] of registry.entries) {
    if (META_TOOL_NAMES.has(name)) continue;
    if (entry.deferred) hasDeferred = true;
    tools[name] = entryToAiSdkTool(entry, ctx, onRan);
  }

  if (hasDeferred) {
    tools[SEARCH_TOOLS_TOOL_NAME] = toolSearch({
      maxResults: SEARCH_TOOLS_MAX_RESULTS,
      search: ({ query, tools: candidates }) => rankDeferredTools(query, candidates),
    });
  }

  return tools as ToolSet;
}

export {
  createAskQuestionsTool,
  createExecuteToolTool,
  createLearnToolsTool,
  createLoadSkillsTool,
};
