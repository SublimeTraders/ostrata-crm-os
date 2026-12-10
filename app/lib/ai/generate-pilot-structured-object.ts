import { generateText, Output, type LanguageModel } from "ai";
import type { z } from "zod";

import { ensureJsonModeInPrompt } from "@/lib/ai/json-mode-prompt";

/** Structured-output wrapper — Qwen/DashScope requires "json" in messages for json_object mode. */
export async function generatePilotStructuredObject<T extends z.ZodType>(input: {
  model: LanguageModel;
  schema: T;
  system: string;
  prompt: string;
}) {
  const result = await generateText({
    model: input.model,
    output: Output.object({ schema: input.schema }),
    instructions: ensureJsonModeInPrompt(input.system),
    prompt: ensureJsonModeInPrompt(input.prompt),
  });
  return { object: result.output as z.infer<T>, usage: result.usage };
}
