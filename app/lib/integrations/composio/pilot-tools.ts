import "server-only";

import { z } from "zod";

import type { ToolIndexEntry } from "@/lib/ai/tool-registry/types";
import { isComposioConfigured, type ComposioToolkit } from "@/lib/integrations/composio/env";
import { executeComposioTool } from "@/lib/integrations/composio/execute";
import { listComposioCatalogToolsForToolkits } from "@/lib/integrations/composio/tools-catalog";
import {
  listUserComposioConnections,
  type UserComposioConnection,
} from "@/lib/integrations/composio/user-connections";
import {
  listWorkspaceComposioDriveConnections,
  type WorkspaceComposioDriveConnection,
} from "@/lib/integrations/composio/workspace-drive-connections";

const composioArgsSchema = z
  .object({})
  .passthrough()
  .describe(
    "Arguments for the integration tool. Optional connected_account_id (or account email) to target one mailbox; omit to read across ALL connected accounts for this toolkit. Writes always use the primary account unless connected_account_id is set.",
  );

const CONNECTED_ACCOUNT_PROPERTY = {
  type: "string",
  description:
    "Optional connected account id or mailbox email. Omit to read across all connected accounts; writes use the primary account.",
};

/** Composio's own parameter schema plus the account selector — what the model fills in. */
function composioModelInputJsonSchema(
  inputParameters: Record<string, unknown> | null,
): Record<string, unknown> {
  const base =
    inputParameters && inputParameters.type === "object" ? inputParameters : null;
  const properties =
    base?.properties && typeof base.properties === "object"
      ? (base.properties as Record<string, unknown>)
      : {};
  return {
    ...base,
    type: "object",
    properties: { ...properties, connected_account_id: CONNECTED_ACCOUNT_PROPERTY },
  };
}

function toolNameForSlug(slug: string): string {
  return `composio_${slug.toLowerCase()}`;
}

function toolkitForSlug(slug: string): ComposioToolkit | null {
  const upper = slug.toUpperCase();
  if (upper.startsWith("GMAIL_")) return "gmail";
  if (upper.startsWith("GOOGLECALENDAR_")) return "googlecalendar";
  if (upper.startsWith("OUTLOOK_")) return "outlook";
  if (upper.startsWith("GOOGLEDRIVE_")) return "googledrive";
  return null;
}

function isWriteToolSlug(slug: string): boolean {
  return /create|send|update|delete|trash|insert|patch|upload|move|reply|modify|add_|remove_|forward|draft/i.test(
    slug,
  );
}

/** Raw Composio Gmail WRITE tools are hidden from Pilot; use curated send/compose paths instead. */
function isHiddenGmailWriteSlug(slug: string): boolean {
  const upper = slug.toUpperCase();
  if (!upper.startsWith("GMAIL_")) return false;
  return isWriteToolSlug(slug);
}

type ExecutionTarget = {
  userId: string;
  connectedAccountId: string;
  accountEmail: string | null;
  isPrimary: boolean;
};

function matchAccountSelector(
  selector: string | undefined,
  rows: ExecutionTarget[],
): ExecutionTarget | null {
  if (!selector?.trim()) return null;
  const needle = selector.trim().toLowerCase();
  return (
    rows.find(
      (r) =>
        r.connectedAccountId.toLowerCase() === needle ||
        (r.accountEmail?.toLowerCase() === needle) ||
        (r.accountEmail?.toLowerCase().includes(needle) ?? false),
    ) ?? null
  );
}

async function listExecutionTargets(input: {
  organizationId: string;
  userId: string;
  toolkit: ComposioToolkit;
}): Promise<ExecutionTarget[]> {
  if (input.toolkit === "googledrive") {
    const drives = await listWorkspaceComposioDriveConnections(input.organizationId);
    return drives.map((d: WorkspaceComposioDriveConnection) => ({
      userId: d.composioUserId,
      connectedAccountId: d.composioConnectedAccountId,
      accountEmail: d.accountEmail,
      isPrimary: d.isPrimary,
    }));
  }

  const rows = await listUserComposioConnections({
    organizationId: input.organizationId,
    userId: input.userId,
    toolkit: input.toolkit,
  });
  return rows.map((r: UserComposioConnection) => ({
    userId: r.composioUserId,
    connectedAccountId: r.composioConnectedAccountId,
    accountEmail: r.accountEmail,
    isPrimary: r.isPrimary,
  }));
}

async function resolveWriteTarget(input: {
  organizationId: string;
  userId: string;
  toolkit: ComposioToolkit;
  connectedAccountId?: string;
}): Promise<ExecutionTarget | null> {
  const all = await listExecutionTargets(input);
  if (all.length === 0) return null;
  const selected = matchAccountSelector(input.connectedAccountId, all);
  if (selected) return selected;
  // Drive has no primary — writes default to the first connected account unless
  // an email / connected_account_id is provided. Personal mail/calendar keep primary.
  if (input.toolkit === "googledrive") return all[0] ?? null;
  return all.find((t) => t.isPrimary) ?? all[0] ?? null;
}

/**
 * Registers every Composio tool for Gmail, Google Calendar, Outlook, and Drive
 * when the matching accounts are connected.
 *
 * Reads without a specific account fan out across ALL connected accounts.
 * Writes use the primary account (or an explicit connected_account_id / email).
 */
export async function buildComposioPilotToolEntries(input: {
  organizationId: string;
  userId: string;
}): Promise<ToolIndexEntry[]> {
  if (!isComposioConfigured()) return [];

  const [outlookConnections, driveConnections, gmailConnections, calendarConnections] =
    await Promise.all([
      listUserComposioConnections({
        organizationId: input.organizationId,
        userId: input.userId,
        toolkit: "outlook",
      }),
      listWorkspaceComposioDriveConnections(input.organizationId),
      listUserComposioConnections({
        organizationId: input.organizationId,
        userId: input.userId,
        toolkit: "gmail",
      }),
      listUserComposioConnections({
        organizationId: input.organizationId,
        userId: input.userId,
        toolkit: "googlecalendar",
      }),
    ]);

  const toolkits = new Set<ComposioToolkit>();
  if (outlookConnections.length > 0) toolkits.add("outlook");
  if (gmailConnections.length > 0) toolkits.add("gmail");
  if (calendarConnections.length > 0) toolkits.add("googlecalendar");
  if (driveConnections.length > 0) toolkits.add("googledrive");

  if (toolkits.size === 0) return [];

  const catalog = await listComposioCatalogToolsForToolkits([...toolkits]);
  const entries: ToolIndexEntry[] = [];

  for (const toolDef of catalog) {
    const toolkit = toolDef.toolkit;
    const slug = toolDef.slug;
    if (isHiddenGmailWriteSlug(slug)) continue;
    const name = toolNameForSlug(slug);
    const isWrite = isWriteToolSlug(slug);

    const multiHint =
      toolkit === "googledrive"
        ? isWrite
          ? " Uses the first connected Drive unless connected_account_id / email is provided. All Drives are indexed for context."
          : " Reads ALL connected workspace Drive accounts when connected_account_id is omitted; tag each result with account email."
        : isWrite
          ? " Uses the primary connected account unless connected_account_id / email is provided."
          : " Reads ALL connected accounts for this toolkit when connected_account_id is omitted; tag each result with account email.";

    entries.push({
      name,
      category: "google",
      description: `[${toolkit}] ${toolDef.description}${multiHint}`,
      displayLabel: toolDef.name,
      isWrite,
      inputSchema: composioArgsSchema,
      modelInputJsonSchema: composioModelInputJsonSchema(toolDef.inputParameters),
      deferred: true,
      execute: async (ctx, args) => {
        if (!ctx.organizationId || !ctx.userId) {
          const message = "Missing workspace context for integration tool.";
          return { ok: false, result: { error: message }, error: message };
        }
        const parsed = composioArgsSchema.safeParse(args ?? {});
        if (!parsed.success) {
          const message = "Invalid integration tool arguments.";
          return { ok: false, result: { error: message }, error: message };
        }
        const connectedAccountId =
          typeof parsed.data.connected_account_id === "string"
            ? parsed.data.connected_account_id
            : typeof parsed.data.connectedAccountId === "string"
              ? parsed.data.connectedAccountId
              : typeof parsed.data.account_email === "string"
                ? parsed.data.account_email
                : typeof parsed.data.email === "string"
                  ? parsed.data.email
                  : undefined;
        const {
          connected_account_id: _a,
          connectedAccountId: _b,
          account_email: _c,
          email: _d,
          ...toolArgs
        } = parsed.data as Record<string, unknown>;

        if (isWrite || connectedAccountId) {
          const target = await resolveWriteTarget({
            organizationId: ctx.organizationId,
            userId: ctx.userId,
            toolkit,
            connectedAccountId,
          });
          if (!target) {
            const message = `No active ${toolkit} connection. Connect under Personal → Connect or Setup → Integrations.`;
            return { ok: false, result: { error: message }, error: message };
          }

          const result = await executeComposioTool({
            toolSlug: slug,
            userId: target.userId,
            connectedAccountId: target.connectedAccountId,
            arguments: toolArgs,
          });

          if (!result.ok) {
            const message = result.error ?? "Integration tool failed.";
            return { ok: false, result: { error: message }, error: message };
          }
          return {
            ok: true,
            result: {
              accountEmail: target.accountEmail,
              connectedAccountId: target.connectedAccountId,
              data: result.data,
            },
          };
        }

        const targets = await listExecutionTargets({
          organizationId: ctx.organizationId,
          userId: ctx.userId,
          toolkit,
        });
        if (targets.length === 0) {
          const message = `No active ${toolkit} connection. Connect under Personal → Connect or Setup → Integrations.`;
          return { ok: false, result: { error: message }, error: message };
        }

        const perAccount = await Promise.all(
          targets.map(async (target) => {
            const result = await executeComposioTool({
              toolSlug: slug,
              userId: target.userId,
              connectedAccountId: target.connectedAccountId,
              arguments: toolArgs,
            });
            return {
              accountEmail: target.accountEmail,
              connectedAccountId: target.connectedAccountId,
              isPrimary: target.isPrimary,
              ok: result.ok,
              error: result.error,
              data: result.data,
            };
          }),
        );

        const anyOk = perAccount.some((r) => r.ok);
        if (!anyOk) {
          const message =
            perAccount.map((r) => r.error).filter(Boolean).join("; ") ||
            "Integration tool failed on all accounts.";
          return { ok: false, result: { accounts: perAccount }, error: message };
        }

        return {
          ok: true,
          result: {
            accounts: perAccount,
            note:
              toolkit === "googledrive"
                ? "Results aggregated across all connected Drive accounts."
                : "Results aggregated across all connected accounts. Primary is only the default for send/write.",
          },
        };
      },
    });
  }

  return entries.filter((entry) => {
    const slug = entry.name.replace(/^composio_/, "").toUpperCase();
    return toolkitForSlug(slug) !== null;
  });
}
