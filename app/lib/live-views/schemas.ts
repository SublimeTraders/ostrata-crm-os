import { z } from "zod";

/** Shared Zod contracts for Pilot tools and future OSTRATA MCP server. */

export const liveViewObjectNamesSchema = z
  .array(z.string())
  .optional()
  .describe("Workspace object names (Contacts, Deals, Cases, etc.)");

export const createLiveViewInputSchema = z.object({
  object_names: liveViewObjectNamesSchema,
  object_name: z.string().optional().describe("Single object shortcut"),
  title: z.string().optional(),
  prompt: z
    .string()
    .optional()
    .describe("Full user intent; defaults to the chat message when omitted"),
  filters: z.record(z.string(), z.unknown()).optional(),
});

export const modifyLiveViewInputSchema = z.object({
  view_id: z.string().uuid(),
  change_request: z.string().describe("What to change in the existing view"),
  regenerate_from_prompt: z
    .boolean()
    .optional()
    .describe("When true, rebuild from the original prompt instead of patching"),
});

export type CreateLiveViewInput = z.infer<typeof createLiveViewInputSchema>;
export type ModifyLiveViewInput = z.infer<typeof modifyLiveViewInputSchema>;

export function liveViewMcpResourceUri(viewId: string): string {
  return `ui://ostrata/live-view/${viewId}`;
}
