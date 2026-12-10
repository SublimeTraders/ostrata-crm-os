import { tool } from "ai";
import { z } from "zod";

import {
  buildSkillCatalogSection,
  findSkillsByNames,
  listActiveSkills,
} from "@/lib/ai/skills/catalog";
import type {
  ToolExecuteResult,
  ToolRegistry,
  ToolRegistryContext,
} from "@/lib/ai/tool-registry/types";
import { applySideEffectsToRunState } from "@/lib/ai/tool-registry/apply-run-state";

export const LOAD_SKILLS_TOOL_NAME = "load_skills";
export const LEARN_TOOLS_TOOL_NAME = "learn_tools";
export const EXECUTE_TOOL_TOOL_NAME = "execute_tool";
export const ASK_QUESTIONS_TOOL_NAME = "ask_questions";

/** Lightweight Zod → learn_tools payload (no zod-to-json-schema dependency). */
function describeZodParameters(schema: z.ZodType): Record<string, unknown> {
  const unwrapped =
    schema instanceof z.ZodOptional || schema instanceof z.ZodDefault
      ? (schema as z.ZodOptional<z.ZodTypeAny> | z.ZodDefault<z.ZodTypeAny>)._def.innerType
      : schema;

  if (unwrapped instanceof z.ZodObject) {
    const shape = unwrapped.shape as Record<string, z.ZodTypeAny>;
    const properties: Record<string, unknown> = {};
    const required: string[] = [];
    for (const [key, value] of Object.entries(shape)) {
      const isOptional =
        value instanceof z.ZodOptional ||
        value instanceof z.ZodDefault ||
        value.isOptional?.() === true;
      properties[key] = {
        description: value.description ?? key,
        type: guessZodTypeName(value),
      };
      if (!isOptional) required.push(key);
    }
    return {
      type: "object",
      properties,
      ...(required.length ? { required } : {}),
    };
  }

  return {
    type: "object",
    description: schema.description ?? "See tool description",
  };
}

function guessZodTypeName(schema: z.ZodTypeAny): string {
  const def = schema._def as { typeName?: string };
  const name = def.typeName ?? "";
  if (name.includes("String")) return "string";
  if (name.includes("Number")) return "number";
  if (name.includes("Boolean")) return "boolean";
  if (name.includes("Array")) return "array";
  if (name.includes("Object")) return "object";
  if (schema instanceof z.ZodOptional || schema instanceof z.ZodDefault) {
    return guessZodTypeName(schema._def.innerType as z.ZodTypeAny);
  }
  return "unknown";
}

function schemaToLearnPayload(entry: {
  name: string;
  description: string;
  inputSchema: z.ZodType;
}): Record<string, unknown> {
  return {
    name: entry.name,
    description: entry.description,
    parameters: describeZodParameters(entry.inputSchema),
  };
}

export function createLoadSkillsTool() {
  return tool({
    description:
      "Load skill documentation (HOW to do specialized tasks). Pass skill name(s) from the Skill Catalog. Call BEFORE learn_tools for specialized domains.",
    inputSchema: z.object({
      skillNames: z
        .array(z.string())
        .min(1)
        .describe("Skill names to load, e.g. [\"data-manipulation\"]"),
    }),
    execute: async ({ skillNames }) => {
      const skills = findSkillsByNames(skillNames);
      if (skills.length === 0) {
        const available = listActiveSkills().map((s) => s.name);
        return {
          ok: false,
          error: `No matching skills. Available: ${available.join(", ")}`,
          available,
        };
      }
      return {
        ok: true,
        skills: skills.map((s) => ({
          name: s.name,
          label: s.label,
          content: s.content,
        })),
      };
    },
  });
}

export function createLearnToolsTool(registry: ToolRegistry) {
  return tool({
    description:
      "Learn tool schemas before calling execute_tool. Pass every tool you need in one call (toolNames array).",
    inputSchema: z.object({
      toolNames: z
        .array(z.string())
        .min(1)
        .describe("Tool names to learn, e.g. [\"count_records\"]"),
    }),
    execute: async ({ toolNames }) => {
      const learned: Record<string, unknown>[] = [];
      const missing: string[] = [];
      for (const name of toolNames) {
        const entry = registry.entries.get(name);
        if (!entry) {
          missing.push(name);
          continue;
        }
        learned.push(schemaToLearnPayload(entry));
      }
      return {
        ok: missing.length === 0,
        learned,
        missing,
        hint:
          missing.length > 0
            ? `Unknown tools: ${missing.join(", ")}. Check the Tool Catalog.`
            : "Call execute_tool with toolName + arguments next.",
      };
    },
  });
}

export function createExecuteToolTool(
  registry: ToolRegistry,
  ctx: ToolRegistryContext,
  onRan?: (toolName: string, displayLabel: string) => void,
) {
  return tool({
    description:
      "Execute a learned tool by name with arguments. Prefer after learn_tools. Preloaded tools may also be run this way.",
    inputSchema: z.object({
      toolName: z.string().describe("Exact tool name from catalog or learn_tools"),
      arguments: z
        .record(z.string(), z.unknown())
        .optional()
        .describe("Arguments matching the learned schema"),
    }),
    execute: async ({ toolName, arguments: args }) => {
      const entry = registry.entries.get(toolName);
      if (!entry) {
        return {
          ok: false,
          result: { error: `Unknown tool "${toolName}"` },
          error: `Unknown tool "${toolName}". Call learn_tools or check the catalog.`,
        } satisfies ToolExecuteResult;
      }

      if (entry.isWrite && ctx.mode === "proactive" && ctx.allowWrites !== true) {
        return {
          ok: false,
          result: { error: "Write tools are disabled in proactive mode" },
          error: "Write tools are disabled in proactive mode",
        } satisfies ToolExecuteResult;
      }

      onRan?.(toolName, entry.displayLabel);
      const result = await entry.execute(ctx, args ?? {});
      applySideEffectsToRunState(ctx, toolName, result);
      return result;
    },
  });
}

const ASK_QUESTION_LETTERS = ["A", "B", "C", "D"] as const;

const LETTERED_OPTION_RE = /^[A-D][.)]\s+/i;

export function letterAskQuestionOptions<
  T extends { options: Array<{ label: string }> },
>(questions: T[]): T[] {
  return questions.map((question) => ({
    ...question,
    options: question.options.map((option, index) => {
      const letter = ASK_QUESTION_LETTERS[index];
      if (!letter || LETTERED_OPTION_RE.test(option.label.trim())) {
        return option;
      }
      return { ...option, label: `${letter}. ${option.label.trim()}` };
    }),
  }));
}

export function createAskQuestionsTool(ctx?: ToolRegistryContext) {
  const replyLanguage = (ctx?.replyLanguage ?? ctx?.locale ?? "en").toLowerCase();
  const copyLocale = (ctx?.locale ?? "en") as "en" | "fr";
  const languageHint =
    replyLanguage === "fr" || copyLocale === "fr"
      ? " Write header, question, option labels, and descriptions in French (e.g. « De quel X parlez-vous ? », « Sociétés » not Companies)."
      : replyLanguage === "en"
        ? " Write header, question, option labels, and descriptions in English."
        : ` Write header, question, option labels, and descriptions in ${replyLanguage}.`;

  return tool({
    description:
      "Ask the user one or more multiple-choice questions when a decision is ambiguous (which record, which object type, create vs find, spelling). Label options A, B, C, D so the user can tap a letter. Prefer tools for look-ups first. Always pause after calling — do not guess." +
      languageHint,
    inputSchema: z.object({
      questions: z
        .array(
          z.object({
            header: z.string(),
            question: z.string(),
            options: z
              .array(
                z.object({
                  label: z.string(),
                  description: z.string().optional(),
                  isRecommended: z.boolean().optional(),
                }),
              )
              .min(2)
              .max(4),
          }),
        )
        .min(1)
        .max(3),
    }),
    execute: async ({ questions }) => {
      const { localizeAskQuestionsCopy } = await import(
        "@/lib/ai/pilot-dossier-clarify"
      );
      const lettered = localizeAskQuestionsCopy(
        letterAskQuestionOptions(questions),
        copyLocale,
      );
      const meta = {
        type: "ask_questions" as const,
        questions: lettered,
        answered: false,
      };
      if (ctx?.runState) {
        ctx.runState.meta = meta;
        ctx.runState.toolCalls.push({
          name: ASK_QUESTIONS_TOOL_NAME,
          status: "done",
        });
      }
      return {
        ok: true,
        status: "awaiting_user",
        questions: lettered,
        hint: "Stop and wait for the user to tap A, B, C, or D. Do not call more tools this turn.",
      };
    },
  });
}

export function skillCatalogForPrompt(): string {
  return buildSkillCatalogSection(listActiveSkills());
}
