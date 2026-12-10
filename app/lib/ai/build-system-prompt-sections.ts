import {
  loadPlatformAiPromptOverrides,
  resolvePlatformAiPromptSection,
} from "@/lib/ai/platform-ai-prompts";
import { skillCatalogForPrompt } from "@/lib/ai/meta-tools/create-meta-tools";
import type { ToolRegistry } from "@/lib/ai/tool-registry/types";
import {
  buildUserContextSection,
  buildReplyLanguageInstruction,
  resolveReplyLanguage,
  resolveReplyLanguageMode,
  type UserContextInput,
} from "@/lib/ai/user-context/build-user-context";

export type SystemPromptSection = {
  title: string;
  content: string;
  estimatedTokenCount: number;
};

const estimateTokenCount = (text: string): number => Math.ceil(text.length / 4);

export function buildWorkspaceInstructionsSection(
  workspaceInstructions: string | null | undefined,
): string | null {
  const trimmed = workspaceInstructions?.trim();
  if (!trimmed) return null;
  return `## Workspace Instructions\n\nCustom instructions for this workspace:\n\n${trimmed}`;
}

export async function buildSystemPromptSections(input: {
  toolRegistry: ToolRegistry;
  userContext: UserContextInput;
  workspaceInstructions?: string | null;
  extraDynamic?: string | null;
}): Promise<{
  sections: SystemPromptSection[];
  combined: string;
  estimatedTokenCount: number;
}> {
  const sections: SystemPromptSection[] = [];
  const overrides = await loadPlatformAiPromptOverrides();

  const push = (title: string, content: string) => {
    sections.push({
      title,
      content,
      estimatedTokenCount: estimateTokenCount(content),
    });
  };

  push("Base Instructions", resolvePlatformAiPromptSection("base", overrides));
  push(
    "Response Format",
    resolvePlatformAiPromptSection("response_format", overrides),
  );

  const workspace = buildWorkspaceInstructionsSection(input.workspaceInstructions);
  if (workspace) {
    push("Workspace Instructions", workspace);
  }

  push("User Context", buildUserContextSection(input.userContext));
  if (input.toolRegistry.catalogSection) {
    push("Tool Catalog", input.toolRegistry.catalogSection);
  }
  push("Skill Catalog", skillCatalogForPrompt());

  if (input.extraDynamic?.trim()) {
    push("Session Context", input.extraDynamic.trim());
  }

  const replyLanguage = resolveReplyLanguage(input.userContext);
  push(
    "Reply Language",
    buildReplyLanguageInstruction(
      replyLanguage,
      resolveReplyLanguageMode(input.userContext),
    ),
  );

  const combined = sections.map((s) => s.content).join("\n\n");
  return {
    sections,
    combined,
    estimatedTokenCount: estimateTokenCount(combined),
  };
}
