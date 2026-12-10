import type { SupabaseClient } from "@supabase/supabase-js";

import { getSupabaseUrl } from "@/lib/supabase/env";

export const WORKSPACE_AVATARS_BUCKET = "workspace-avatars";
export const DEFAULT_PILOT_NAME = "Pilot";
export const MAX_WORKSPACE_NAME_LENGTH = 120;
export const MAX_PILOT_NAME_LENGTH = 80;
export const MAX_AVATAR_BYTES = 2 * 1024 * 1024;

export const WORKSPACE_AVATAR_MAX_SIZE_LABEL = "2 MB";

export function isWorkspaceAvatarTooLarge(fileSizeBytes: number): boolean {
  return fileSizeBytes > MAX_AVATAR_BYTES;
}

export function workspaceAvatarTooLargeMessage(): string {
  return `This image is too large. Choose a file of ${WORKSPACE_AVATAR_MAX_SIZE_LABEL} or less.`;
}

export function isWorkspaceAvatarStorageSizeError(error: {
  message?: string;
  statusCode?: string | number;
}): boolean {
  const message = (error.message ?? "").toLowerCase();
  if (message.includes("too large") || message.includes("file size")) {
    return true;
  }
  if (message.includes("maximum") && (message.includes("size") || message.includes("limit"))) {
    return true;
  }
  if (message.includes("payload") && message.includes("large")) {
    return true;
  }
  return String(error.statusCode ?? "") === "413";
}

const AVATAR_MIME_TO_EXT: Record<string, string> = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
  "image/gif": "gif",
};

export const AVATAR_MIME_TYPES = Object.keys(AVATAR_MIME_TO_EXT);

const AVATAR_EXT_TO_MIME: Record<string, string> = {
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  png: "image/png",
  webp: "image/webp",
  gif: "image/gif",
};

/** macOS and some browsers omit `file.type`; fall back to the file extension. */
export function resolveWorkspaceAvatarMimeType(file: File): string | null {
  const fromType = file.type.trim().toLowerCase();
  if (AVATAR_MIME_TYPES.includes(fromType)) {
    return fromType;
  }
  const ext = file.name.split(".").pop()?.trim().toLowerCase() ?? "";
  return AVATAR_EXT_TO_MIME[ext] ?? null;
}

export type WorkspaceBranding = {
  workspaceName: string;
  pilotName: string;
  avatarPath: string | null;
  avatarUrl: string | null;
};

export function workspaceAvatarStoragePath(
  organizationId: string,
  mimeType: string,
  uploadedAtMs: number = Date.now(),
): string | null {
  const ext = AVATAR_MIME_TO_EXT[mimeType];
  if (!ext) {
    return null;
  }
  return `${organizationId}/avatar-${uploadedAtMs}.${ext}`;
}

export function workspaceAvatarPublicUrl(avatarPath: string | null | undefined): string | null {
  if (!avatarPath?.trim()) {
    return null;
  }
  const base = getSupabaseUrl().replace(/\/$/, "");
  return `${base}/storage/v1/object/public/${WORKSPACE_AVATARS_BUCKET}/${avatarPath}`;
}

export function normalizePilotName(value: string | null | undefined): string {
  const trimmed = value?.trim() ?? "";
  if (!trimmed) {
    return DEFAULT_PILOT_NAME;
  }
  return trimmed.slice(0, MAX_PILOT_NAME_LENGTH);
}

export function isValidPilotName(value: string): boolean {
  const trimmed = value.trim();
  return trimmed.length > 0 && trimmed.length <= MAX_PILOT_NAME_LENGTH;
}

export function isValidWorkspaceName(value: string): boolean {
  const trimmed = value.trim();
  return trimmed.length > 0 && trimmed.length <= MAX_WORKSPACE_NAME_LENGTH;
}

export async function getWorkspaceBranding(
  supabase: SupabaseClient,
  organizationId: string,
): Promise<WorkspaceBranding> {
  const { data, error } = await supabase
    .from("organizations")
    .select("name, pilot_name, avatar_path")
    .eq("id", organizationId)
    .maybeSingle();

  if (error) {
    console.error("[workspace] getWorkspaceBranding", error);
    return {
      workspaceName: "Workspace",
      pilotName: DEFAULT_PILOT_NAME,
      avatarPath: null,
      avatarUrl: null,
    };
  }

  const avatarPath = data?.avatar_path ?? null;

  return {
    workspaceName: data?.name?.trim() || "Workspace",
    pilotName: normalizePilotName(data?.pilot_name),
    avatarPath,
    avatarUrl: workspaceAvatarPublicUrl(avatarPath),
  };
}

export type UpdateWorkspaceBrandingNamesResult =
  | { ok: true; workspaceName: string; pilotName: string }
  | {
      ok: false;
      error:
        | "invalid_workspace_name"
        | "invalid_pilot_name"
        | "not_found"
        | "unknown";
    };

export async function updateWorkspaceBrandingNames(
  supabase: SupabaseClient,
  organizationId: string,
  input: { workspaceName: string; pilotName: string },
): Promise<UpdateWorkspaceBrandingNamesResult> {
  const workspaceName = input.workspaceName.trim();
  const pilotName = input.pilotName.trim();

  if (!isValidWorkspaceName(workspaceName)) {
    return { ok: false, error: "invalid_workspace_name" };
  }

  if (!isValidPilotName(pilotName)) {
    return { ok: false, error: "invalid_pilot_name" };
  }

  const { data, error } = await supabase
    .from("organizations")
    .update({
      name: workspaceName,
      pilot_name: pilotName,
    })
    .eq("id", organizationId)
    .select("id")
    .maybeSingle();

  if (error) {
    console.error("[workspace] updateWorkspaceBrandingNames", error);
    return { ok: false, error: "unknown" };
  }

  if (!data) {
    return { ok: false, error: "not_found" };
  }

  return { ok: true, workspaceName, pilotName };
}

export type SetWorkspaceAvatarPathResult =
  | { ok: true; avatarPath: string; avatarUrl: string }
  | { ok: false; error: "not_found" | "unknown" };

export async function setWorkspaceAvatarPath(
  supabase: SupabaseClient,
  organizationId: string,
  avatarPath: string,
): Promise<SetWorkspaceAvatarPathResult> {
  const { data, error } = await supabase
    .from("organizations")
    .update({ avatar_path: avatarPath })
    .eq("id", organizationId)
    .select("id")
    .maybeSingle();

  if (error) {
    console.error("[workspace] setWorkspaceAvatarPath", error);
    return { ok: false, error: "unknown" };
  }

  if (!data) {
    return { ok: false, error: "not_found" };
  }

  return {
    ok: true,
    avatarPath,
    avatarUrl: workspaceAvatarPublicUrl(avatarPath) ?? "",
  };
}

export type ClearWorkspaceAvatarResult =
  | { ok: true }
  | { ok: false; error: "not_found" | "unknown" };

export async function clearWorkspaceAvatarPath(
  supabase: SupabaseClient,
  organizationId: string,
): Promise<ClearWorkspaceAvatarResult> {
  const { data, error } = await supabase
    .from("organizations")
    .update({ avatar_path: null })
    .eq("id", organizationId)
    .select("id")
    .maybeSingle();

  if (error) {
    console.error("[workspace] clearWorkspaceAvatarPath", error);
    return { ok: false, error: "unknown" };
  }

  if (!data) {
    return { ok: false, error: "not_found" };
  }

  return { ok: true };
}
