import { revalidatePath } from "next/cache";
import { NextResponse } from "next/server";

import {
  clearMemberAvatarPath,
  memberAvatarStoragePath,
  setMemberAvatarPath,
  WORKSPACE_AVATARS_BUCKET,
} from "@/lib/workspace/member-avatar";
import { createClient } from "@/lib/supabase/server";
import { createServiceRoleClient } from "@/lib/supabase/service-role";
import { requireWorkspaceMembership } from "@/lib/workspace/membership";
import {
  isWorkspaceAvatarStorageSizeError,
  isWorkspaceAvatarTooLarge,
  resolveWorkspaceAvatarMimeType,
} from "@/lib/workspace/workspace-branding";

type AvatarUploadError =
  | "invalid_file"
  | "invalid_type"
  | "file_too_large"
  | "upload_failed"
  | "not_found"
  | "unauthorized"
  | "unknown";

function errorResponse(error: AvatarUploadError, status: number) {
  return NextResponse.json({ ok: false as const, error }, { status });
}

function revalidatePersonal() {
  revalidatePath("/dashboard/personal/settings");
  revalidatePath("/dashboard/personal/connect");
  revalidatePath("/dashboard/operations");
  revalidatePath("/dashboard", "layout");
}

export async function POST(request: Request) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return errorResponse("unauthorized", 401);
  }

  let membership;
  try {
    membership = await requireWorkspaceMembership();
  } catch {
    return errorResponse("unauthorized", 401);
  }

  if (membership.userId !== user.id) {
    return errorResponse("unauthorized", 401);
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

  const storagePath = memberAvatarStoragePath(
    membership.organizationId,
    membership.userId,
    mimeType,
    Date.now(),
  );
  if (!storagePath) {
    return errorResponse("invalid_type", 400);
  }

  const service = createServiceRoleClient();
  const { data: memberRow } = await service
    .from("organization_members")
    .select("avatar_path")
    .eq("organization_id", membership.organizationId)
    .eq("user_id", membership.userId)
    .maybeSingle();

  const previousPath = memberRow?.avatar_path;
  const bytes = Buffer.from(await file.arrayBuffer());

  const { error: uploadError } = await service.storage
    .from(WORKSPACE_AVATARS_BUCKET)
    .upload(storagePath, bytes, {
      upsert: false,
      contentType: mimeType,
      cacheControl: "3600",
    });

  if (uploadError) {
    console.error("[member] avatar upload storage", uploadError);
    if (isWorkspaceAvatarStorageSizeError(uploadError)) {
      return errorResponse("file_too_large", 413);
    }
    return errorResponse("upload_failed", 500);
  }

  if (previousPath && previousPath !== storagePath) {
    await service.storage.from(WORKSPACE_AVATARS_BUCKET).remove([previousPath]);
  }

  const result = await setMemberAvatarPath(
    service,
    membership.organizationId,
    membership.userId,
    storagePath,
  );

  if (!result.ok) {
    console.error("[member] avatar set path", result.error);
    return errorResponse(result.error === "not_found" ? "not_found" : "unknown", 500);
  }

  revalidatePersonal();
  return NextResponse.json({ ok: true as const, avatarUrl: result.avatarUrl });
}

export async function DELETE() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return errorResponse("unauthorized", 401);
  }

  let membership;
  try {
    membership = await requireWorkspaceMembership();
  } catch {
    return errorResponse("unauthorized", 401);
  }

  if (membership.userId !== user.id) {
    return errorResponse("unauthorized", 401);
  }

  const service = createServiceRoleClient();
  const { data: memberRow } = await service
    .from("organization_members")
    .select("avatar_path")
    .eq("organization_id", membership.organizationId)
    .eq("user_id", membership.userId)
    .maybeSingle();

  const previousPath = memberRow?.avatar_path;
  const result = await clearMemberAvatarPath(
    service,
    membership.organizationId,
    membership.userId,
  );

  if (!result.ok) {
    console.error("[member] avatar clear path", result.error);
    return errorResponse(result.error === "not_found" ? "not_found" : "unknown", 500);
  }

  if (previousPath) {
    await service.storage.from(WORKSPACE_AVATARS_BUCKET).remove([previousPath]);
  }

  revalidatePersonal();
  return NextResponse.json({ ok: true as const });
}
