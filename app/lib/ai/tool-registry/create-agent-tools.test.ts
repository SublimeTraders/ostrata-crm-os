import { beforeAll, describe, expect, it, vi } from "vitest";
import { z } from "zod";

vi.mock("@/i18n/navigation", () => ({
  Link: "a",
  redirect: vi.fn(),
  usePathname: () => "/",
  useRouter: () => ({ push: vi.fn(), replace: vi.fn() }),
}));
vi.mock("next/cache", () => ({
  revalidatePath: vi.fn(),
  revalidateTag: vi.fn(),
  unstable_cache: (fn: unknown) => fn,
}));
vi.mock("next/headers", () => ({
  cookies: async () => ({ get: () => undefined }),
  headers: async () => new Headers(),
}));

import { buildCrmToolEntries } from "@/lib/ai/tool-registry/build-crm-tools";
import {
  createAgentAiSdkTools,
  SEARCH_TOOLS_TOOL_NAME,
} from "@/lib/ai/tool-registry/build-registry";
import { createToolRegistry } from "@/lib/ai/tool-registry/catalog";

describe("createAgentAiSdkTools", () => {
  beforeAll(() => {
    // Ensure mocks are registered before first import consumers run.
  });

  it("exposes CRM tools directly and never learn_tools / execute_tool", () => {
    const registry = createToolRegistry({
      entries: buildCrmToolEntries([], {
        canCreate: true,
        canUpdate: true,
        canDelete: true,
        allowWrites: true,
      }),
    });
    const names = Object.keys(createAgentAiSdkTools(registry, {} as never));
    expect(names).toEqual(
      expect.arrayContaining([
        "count_records",
        "search_records",
        "load_skills",
        "ask_questions",
      ]),
    );
    expect(names).not.toContain("learn_tools");
    expect(names).not.toContain("execute_tool");
    expect(names).not.toContain(SEARCH_TOOLS_TOOL_NAME);
  });

  it("marks Composio tools deferred and adds search_tools", () => {
    const registry = createToolRegistry({
      entries: [
        {
          name: "composio_outlook_list_messages",
          category: "google",
          description: "[outlook] List messages",
          displayLabel: "Outlook",
          isWrite: false,
          deferred: true,
          inputSchema: z.object({}),
          execute: async () => ({ ok: true }),
        },
      ],
    });
    const tools = createAgentAiSdkTools(registry, {} as never) as Record<
      string,
      { deferLoading?: boolean }
    >;
    expect(tools[SEARCH_TOOLS_TOOL_NAME]).toBeTruthy();
    expect(tools.composio_outlook_list_messages?.deferLoading).toBe(true);
  });
});
