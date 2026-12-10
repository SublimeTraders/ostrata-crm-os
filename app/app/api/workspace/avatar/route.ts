import { revalidatePath } from "next/cache";
import { NextResponse } from "next/server";

import { createClient } from "@/lib/supabase/server";
import { createServiceRoleClient } from "@/lib/supabase/service-role";
import { isWorkspaceAdminRole } from "@/lib/workspace/membership";
import {
  isWorkspaceAvatarStorageSizeError,
  isWorkspaceAvatarTooLarge,
  resolveWorkspaceAvatarMimeType,
  setWorkspaceAvatarPath,
  WORKSPACE_AVATARS_BUCKET,
  workspaceAvatarStoragePath,
} from "@/lib/workspace/workspace-branding";
import { CONFIGURE_PATHS } from "@/lib/workspace/configure-paths";

type AvatarUploadError =
  | "invalid_file"
  | "invalid_type"
  | "file_too_large"
  | "upload_failed"
  | "not_found"
  | "unauthorized"
  | "forbidden"
  | "unknown";

function revalidateConfigure() {
  for (const path of CONFIGURE_PATHS) {
    revalidatePath(path);
  }
  revalidatePath("/dashboard/operations");
  revalidatePath("/dashboard", "layout");
}

function errorResponse(error: AvatarUploadError, status: number) {
  return NextResponse.json({ ok: false as const, error }, { status });
}

export async function POST(request: Request) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return errorResponse("unauthorized", 401);
  }

  const { data: membership, error: membershipError } = await supabase
    .from("organization_members")
    .select("organization_id, role")
    .eq("user_id", user.id)
    .maybeSingle();

  if (membershipError) {
    console.error("[workspace] avatar upload membership", membershipError);
    return errorResponse("unknown", 500);
  }

  if (!membership || !isWorkspaceAdminRole(membership.role)) {
    return errorResponse("forbidden", 403);
  }

  let formData: FormData;
  try {
    formData = await request.formData();
  } catch {
    return errorResponse("invalid_file", 400);
  }

  const file = formData.get("file");
  if (!(file instanceof File) || file.size === 0) {
    return errorResponse("invalid_file", 400);
  }

  if (isWorkspaceAvatarTooLarge(file.size)) {
    return errorResponse("file_too_large", 413);
  }

  const mimeType = resolveWorkspaceAvatarMimeType(file);
  if (!mimeType) {
    return errorResponse("invalid_type", 400);
  }

  const storagePath = workspaceAvatarStoragePath(
    membership.organization_id,
    mimeType,
    Date.now(),
  );
  if (!storagePath) {
    return errorResponse("invalid_type", 400);
  }

  const bytes = Buffer.from(await file.arrayBuffer());
  const service = createServiceRoleClient();

  const { error: uploadError } = await service.storage
    .from(WORKSPACE_AVATARS_BUCKET)
    .upload(storagePath, bytes, {
      upsert: false,
      contentType: mimeType,
      cacheControl: "3600",
    });

  if (uploadError) {
    console.error("[workspace] avatar upload storage", uploadError);
    if (isWorkspaceAvatarStorageSizeError(uploadError)) {
      return errorResponse("file_too_large", 413);
    }
    return errorResponse("upload_failed", 500);
  }

  const { data: org } = await supabase
    .from("organizations")
    .select("avatar_path")
    .eq("id", membership.organization_id)
    .maybeSingle();

  const previousPath = org?.avatar_path;
  if (previousPath && previousPath !== storagePath) {
    await service.storage.from(WORKSPACE_AVATARS_BUCKET).remove([previousPath]);
  }

  const result = await setWorkspaceAvatarPath(
    supabase,
    membership.organization_id,
    storagePath,
  );

  if (!result.ok) {
    return errorResponse(result.error === "not_found" ? "not_found" : "unknown", 500);
  }

  revalidateConfigure();
  return NextResponse.json({ ok: true as const, avatarUrl: result.avatarUrl });
}
