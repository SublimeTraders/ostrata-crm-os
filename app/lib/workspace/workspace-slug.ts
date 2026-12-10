import { randomBytes } from "node:crypto";

import type { createServiceRoleClient } from "@/lib/supabase/service-role";

type ServiceClient = ReturnType<typeof createServiceRoleClient>;

/** Total length of a workspace join code (e.g. Ostrata-x8df8g5h62). */
export const WORKSPACE_CODE_LENGTH = 18;

const MIN_RANDOM_SEGMENT = 8;
const RANDOM_CHARSET = "abcdefghijklmnopqrstuvwxyz0123456789";
const MAX_ALLOCATION_ATTEMPTS = 64;

function randomSegment(length: number): string {
  const bytes = randomBytes(length);
  let out = "";
  for (let i = 0; i < length; i += 1) {
    out += RANDOM_CHARSET[bytes[i]! % RANDOM_CHARSET.length];
  }
  return out;
}

/** Title-cased alphanumeric prefix from the workspace display name. */
function workspaceNamePrefix(name: string, maxLen: number): string {
  const letters = name.replace(/[^a-zA-Z0-9]/g, "");
  if (!letters) {
    return "Ws";
  }

  const lower = letters.toLowerCase();
  const titled = lower.charAt(0).toUpperCase() + lower.slice(1);
  return titled.slice(0, maxLen);
}

/** Builds an 18-character code: `{Name}-{random}` (e.g. Ostrata-x8df8g5h62). */
export function buildWorkspaceJoinCode(workspaceName: string): string {
  const maxPrefixLen = WORKSPACE_CODE_LENGTH - 1 - MIN_RANDOM_SEGMENT;
  let prefix = workspaceNamePrefix(workspaceName, maxPrefixLen);
  if (prefix.length < 2) {
    prefix = "Ws";
  }

  const randomLen = WORKSPACE_CODE_LENGTH - prefix.length - 1;
  return `${prefix}-${randomSegment(randomLen)}`;
}

export function normalizeWorkspaceSlugInput(input: string): string {
  return input.trim().toLowerCase();
}

export function isValidWorkspaceSlug(slug: string): boolean {
  const normalized = normalizeWorkspaceSlugInput(slug);
  if (normalized.length !== WORKSPACE_CODE_LENGTH) {
    return false;
  }

  return /^[a-z0-9]+-[a-z0-9]+$/.test(normalized);
}

/** @deprecated Use {@link buildWorkspaceJoinCode}. */
export function slugifyWorkspaceName(name: string): string {
  return workspaceNamePrefix(name, 12).toLowerCase();
}

/** Case-insensitive check against `organizations.workspace_slug` (unique in the database). */
export async function workspaceCodeIsTaken(
  service: ServiceClient,
  code: string,
  excludeOrganizationId?: string,
): Promise<boolean> {
  const trimmed = code.trim();
  if (!trimmed) {
    return false;
  }

  let query = service.from("organizations").select("id").ilike("workspace_slug", trimmed);

  if (excludeOrganizationId) {
    query = query.neq("id", excludeOrganizationId);
  }

  const { data, error } = await query.limit(1).maybeSingle();
  if (error) {
    console.error("[workspace-slug] taken check", error);
    return true;
  }

  return Boolean(data);
}

/**
 * Allocates a join code that is not yet used. Uniqueness is enforced again on insert
 * via a database unique index on `lower(trim(workspace_slug))`.
 */
export async function allocateUniqueWorkspaceSlug(
  service: ServiceClient,
  workspaceName: string,
): Promise<string> {
  for (let attempt = 0; attempt < MAX_ALLOCATION_ATTEMPTS; attempt += 1) {
    const nameSeed =
      attempt === 0 ? workspaceName : `${workspaceName}${randomSegment(2)}`;
    const candidate = buildWorkspaceJoinCode(nameSeed);

    if (!(await workspaceCodeIsTaken(service, candidate))) {
      return candidate;
    }
  }

  throw new Error("Could not allocate a unique workspace join code");
}

export function isWorkspaceSlugUniqueViolation(error: { code?: string; message?: string }): boolean {
  return error.code === "23505" || /duplicate key|unique constraint/i.test(error.message ?? "");
}

export async function findOrganizationByWorkspaceSlug(
  service: ServiceClient,
  slugInput: string,
): Promise<{ id: string; name: string; workspaceSlug: string } | null> {
  const slug = normalizeWorkspaceSlugInput(slugInput);
  if (!isValidWorkspaceSlug(slug)) {
    return null;
  }

  const { data, error } = await service
    .from("organizations")
    .select("id, name, workspace_slug")
    .ilike("workspace_slug", slug)
    .eq("is_active", true)
    .limit(1);

  if (error) {
    console.error("[workspace-slug] find by code", error);
    return null;
  }

  const row = data?.[0];
  if (!row?.workspace_slug) {
    return null;
  }

  if ((data?.length ?? 0) > 1) {
    console.error("[workspace-slug] multiple organizations matched one join code", slug);
  }

  return {
    id: row.id,
    name: row.name,
    workspaceSlug: row.workspace_slug,
  };
}
