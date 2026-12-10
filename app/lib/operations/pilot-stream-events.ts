import type { AgentStepEvent } from "@/lib/ai/tool-registry/types";
import type { PilotHandlerResult } from "@/lib/operations/pilot-message-handler";

export type PilotStreamStepPayload = {
  type: "step";
  step: AgentStepEvent;
};

export type PilotStreamResultPayload = {
  type: "result";
  result: PilotHandlerResult;
};

export type PilotStreamErrorPayload = {
  type: "error";
  error: string;
};

export type PilotStreamEvent =
  | PilotStreamStepPayload
  | PilotStreamResultPayload
  | PilotStreamErrorPayload;

export function encodePilotStreamEvent(event: PilotStreamEvent): string {
  return `${JSON.stringify(event)}\n`;
}

export function formatStepLabel(step: AgentStepEvent): string {
  switch (step.type) {
    case "thought":
      return step.label;
    case "loaded_skill":
      return `Loaded ${step.skillNames.join(", ")}`;
    case "learned_tools":
      return `Learned ${step.toolNames.join(", ")}`;
    case "ran_tool":
      return step.displayLabel || step.toolName;
    case "text_delta":
      return "";
    case "done":
      return "Done";
    default:
      return "Working";
  }
}
