"use server";

import { redirect } from "next/navigation";

import { FULL_PLATFORM_ADMIN_PERMISSIONS } from "@/lib/admin/platform-admin-permissions";
import { isSetupComplete } from "@/lib/setup/is-setup-complete";
import { createServiceRoleClient } from "@/lib/supabase/service-role";

function isValidEmail(value: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value);
}

/**
 * First-run bootstrap: create the initial platform admin (email confirmed)
 * and mark setup complete. Refuses when any platform_admins row already exists.
 */
export async function completeInitialSetup(formData: FormData): Promise<void> {
  if (await isSetupComplete()) {
    redirect("/login");
  }

  const email = String(formData.get("email") ?? "")
    .trim()
    .toLowerCase();
  const password = String(formData.get("password") ?? "");
  const instanceName = String(formData.get("instanceName") ?? "").trim();

  if (!isValidEmail(email) || password.length < 8 || !instanceName) {
    redirect("/setup?error=invalid_input");
  }

  const service = createServiceRoleClient();
  const now = new Date().toISOString();

  const { data, error } = await service.auth.admin.createUser({
    email,
    password,
    email_confirm: true,
    user_metadata: {
      instance_name: instanceName,
      first_name: "Admin",
      last_name: instanceName.slice(0, 64),
    },
  });

  if (error || !data.user) {
    const lower = error?.message?.toLowerCase() ?? "";
    if (lower.includes("already") || error?.code === "user_already_exists") {
      redirect("/setup?error=email_taken");
    }
    console.error("[setup] createUser", error);
    redirect("/setup?error=unknown");
  }

  const userId = data.user.id;

  const { error: adminError } = await service.from("platform_admins").upsert(
    {
      user_id: userId,
      permissions: FULL_PLATFORM_ADMIN_PERMISSIONS,
      invited_by: null,
      updated_at: now,
    },
    { onConflict: "user_id" },
  );

  if (adminError) {
    console.error("[setup] platform_admins upsert", adminError);
    try {
      await service.auth.admin.deleteUser(userId);
    } catch (cleanupErr) {
      console.error("[setup] cleanup user", cleanupErr);
    }
    redirect("/setup?error=unknown");
  }

  await service.from("profiles").upsert(
    { user_id: userId, status: "active", updated_at: now },
    { onConflict: "user_id" },
  );

  redirect("/login?notice=setup_complete");
}
