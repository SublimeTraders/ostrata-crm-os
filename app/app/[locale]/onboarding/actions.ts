"use server";

import { cookies } from "next/headers";
import { getLocale } from "next-intl/server";
import { redirect } from "next/navigation";

import { redirect as localizedRedirect } from "@/i18n/navigation";
import { resolveEmailConfirmed } from "@/lib/auth/email-confirmation";
import { POST_AUTH_PAYMENT_PATH } from "@/lib/auth/post-auth-routing";
import { resolvePostCreateRedirect } from "@/lib/auth/post-create-redirect";
import type { AppLocale } from "@/i18n/config";
import {
  BILLING_INTENT_COOKIE,
  billingIntentCookieValue,
  clearBillingIntent,
  readBillingIntent,
} from "@/lib/billing/billing-intent";
import { SEAT_QTY_MAX, SEAT_QTY_MIN } from "@/lib/billing/pricing";
import {
  canStartSeatSubscription,
  getOrganizationBillingState,
  isBillingSubscriptionHealthy,
} from "@/lib/billing/organization-billing";
import { createClient } from "@/lib/supabase/server";
import { createServiceRoleClient } from "@/lib/supabase/service-role";
import {
  sendJoinRequestAdminNotificationEmail,
} from "@/lib/notifications/join-request-email";
import {
  assertUserCanRequestJoin,
  createWorkspaceJoinRequest,
  listWorkspaceAdminEmails,
} from "@/lib/workspace/join-requests";
import {
  allocateUniqueWorkspaceSlug,
  isWorkspaceSlugUniqueViolation,
} from "@/lib/workspace/workspace-slug";
import { ensureDefaultObjectSchemasForOrg } from "@/lib/workspace/ensure-default-object-schemas";
import { prepareOrganizationMemberFields } from "@/lib/workspace/organization-member-profile";
import { SYSTEM_PERMISSION_PROFILE_IDS } from "@/lib/workspace/permission-profiles";
import {
  touchLastSeenAndLogActivity,
  USER_ACTIVITY_ACTION,
} from "@/lib/user-activity";
import { getAppLocale } from "@/lib/i18n/locale";
import { sendWorkspaceCreatedEmail } from "@/lib/notifications/signup-flow-email";
import { memberHasActiveSeat } from "@/lib/workspace/seats";

const MAX_ORG_NAME_LENGTH = 120;

/** Where to send a member who still needs payment before Operations. */
export async function redirectPathForIncompleteBilling(input: {
  organizationId: string;
  userId: string;
}): Promise<string> {
  const service = createServiceRoleClient();
  const [billing, hasSeat, intent] = await Promise.all([
    getOrganizationBillingState(service, input.organizationId),
    memberHasActiveSeat(service, input.organizationId, input.userId),
    readBillingIntent(),
  ]);

  if (hasSeat || isBillingSubscriptionHealthy(billing?.billingStatus ?? null)) {
    return "/dashboard/operations";
  }

  const { data: org } = await service
    .from("organizations")
    .select("trial_suspended_at")
    .eq("id", input.organizationId)
    .maybeSingle();

  if (org?.trial_suspended_at) {
    return "/dashboard/billing";
  }

  // Explicit PRO cart from pricing → payment; otherwise Free CRM (Operations).
  if (
    intent.source === "pricing" &&
    (intent.quantity >= 1 || Boolean(intent.promotionCode)) &&
    canStartSeatSubscription(billing?.billingStatus ?? null)
  ) {
    return POST_AUTH_PAYMENT_PATH;
  }

  return "/dashboard/operations";
}

function parseSeatIntent(formData: FormData): {
  quantity: number;
  interval: "month" | "year";
} {
  const quantity = Math.round(Number(formData.get("quantity")));
  const intervalRaw = String(formData.get("interval") ?? "year");
  const interval = intervalRaw === "month" ? "month" : "year";
  if (
    !Number.isInteger(quantity) ||
    quantity < SEAT_QTY_MIN ||
    quantity > SEAT_QTY_MAX
  ) {
    return { quantity: 1, interval: "year" };
  }
  return { quantity, interval };
}

/**
 * Creates an organization and inserts the current user as owner using direct
 * table inserts. Session user id comes from the Supabase server client.
 */
export async function createOrganization(name: string): Promise<void> {
  const trimmed = name.trim();
  if (!trimmed) {
    redirect("/onboarding/create?error=name");
  }
  if (trimmed.length > MAX_ORG_NAME_LENGTH) {
    redirect("/onboarding/create?error=name_length");
  }

  const supabase = await createClient();

  const {
    data: { user },
    error: userError,
  } = await supabase.auth.getUser();

  if (userError || !user) {
    redirect("/login?next=/onboarding/create");
  }

  const emailConfirmed = await resolveEmailConfirmed(supabase, user);

  if (!emailConfirmed) {
    redirect("/onboarding?error=email_not_confirmed");
  }

  const { data: existing } = await supabase
    .from("organization_members")
    .select("organization_id")
    .eq("user_id", user.id)
    .maybeSingle();

  if (existing) {
    redirect(
      await redirectPathForIncompleteBilling({
        organizationId: existing.organization_id as string,
        userId: user.id,
      }),
    );
  }

  const service = createServiceRoleClient();
  let orgRow: { id: string } | null = null;

  for (let attempt = 0; attempt < 5; attempt += 1) {
    const workspaceSlug = await allocateUniqueWorkspaceSlug(service, trimmed);
    const { data, error: orgError } = await supabase
      .from("organizations")
      .insert({
        name: trimmed,
        workspace_slug: workspaceSlug,
        // Preset-only: new orgs inherit the platform AI quality preset.
        is_active: true,
        created_by: user.id,
      })
      .select("id")
      .single();

    if (!orgError && data) {
      orgRow = data;
      break;
    }

    if (orgError && isWorkspaceSlugUniqueViolation(orgError)) {
      continue;
    }

    console.error("[onboarding] create organization", orgError);
    redirect("/onboarding/create?error=unknown");
  }

  if (!orgRow) {
    redirect("/onboarding/create?error=unknown");
  }

  const memberFields = await prepareOrganizationMemberFields(service, {
    user,
    organizationName: trimmed,
  });
  if (!memberFields) {
    redirect("/onboarding/create?error=unknown");
  }

  const { error: memberError } = await supabase
    .from("organization_members")
    .insert({
      user_id: user.id,
      organization_id: orgRow.id,
      role: "owner",
      permission_profile_id: SYSTEM_PERMISSION_PROFILE_IDS.WORKSPACE_ADMIN,
      first_name: memberFields.first_name,
      last_name: memberFields.last_name,
      username: memberFields.username,
    });

  if (memberError) {
    redirect("/onboarding/create?error=unknown");
  }

  await ensureDefaultObjectSchemasForOrg(orgRow.id, supabase);

  const { provisionFreeWorkspace } = await import(
    "@/lib/billing/plan-entitlements"
  );
  let provisioned = await provisionFreeWorkspace(service, {
    organizationId: orgRow.id,
    ownerUserId: user.id,
  });
  if (!provisioned.ok) {
    console.error("[onboarding] provision free workspace", provisioned.error);
    // One retry — avoids leaving the owner locked out of Operations (0 seats).
    provisioned = await provisionFreeWorkspace(service, {
      organizationId: orgRow.id,
      ownerUserId: user.id,
    });
    if (!provisioned.ok) {
      console.error(
        "[onboarding] provision free workspace retry failed",
        provisioned.error,
      );
    }
  }

  await touchLastSeenAndLogActivity(supabase, user.id, {
    action: USER_ACTIVITY_ACTION.ORG_CREATE,
    organizationId: orgRow.id,
    metadata: { organization_name: trimmed },
  });

  if (user.email) {
    await sendWorkspaceCreatedEmail(user.email, trimmed, await getAppLocale());
  }

  const intent = await readBillingIntent();
  const next = await resolvePostCreateRedirect({
    quantity: intent.quantity,
    hasPromotionCode: Boolean(intent.promotionCode),
    source: intent.source ?? "onboarding",
  });
  redirect(next);
}

/** HTML form entrypoint: optional seats (pricing) + workspace name → plans/payment. */
export async function submitCreateOrganization(formData: FormData): Promise<void> {
  const intent = parseSeatIntent(formData);
  const jar = await cookies();
  const existingIntent = await readBillingIntent();
  const keepPricingSource = existingIntent.source === "pricing";
  const promotionCode = existingIntent.promotionCode
    ? existingIntent.promotionCode
    : undefined;
  const paidFromPricing =
    keepPricingSource && (intent.quantity >= 2 || Boolean(promotionCode));
  const quantity = paidFromPricing ? intent.quantity : 1;
  const interval = paidFromPricing ? intent.interval : "month";
  jar.set(
    BILLING_INTENT_COOKIE,
    billingIntentCookieValue({
      quantity,
      interval,
      source: paidFromPricing ? "pricing" : "onboarding",
      ...(paidFromPricing && promotionCode ? { promotionCode } : {}),
    }),
    {
      httpOnly: true,
      sameSite: "lax",
      path: "/",
      maxAge: 60 * 60 * 24 * 7,
    },
  );
  await createOrganization(String(formData.get("name") ?? ""));
}

export async function submitJoinWorkspaceRequest(formData: FormData): Promise<void> {
  // Join never pays — drop any pricing / seat cart.
  await clearBillingIntent();

  const workspaceSlug = String(formData.get("workspaceSlug") ?? "").trim();
  const message = String(formData.get("message") ?? "").trim();

  const supabase = await createClient();
  const {
    data: { user },
    error: userError,
  } = await supabase.auth.getUser();

  if (userError || !user) {
    redirect("/login?next=/onboarding/join");
  }

  const emailConfirmed = await resolveEmailConfirmed(supabase, user);
  if (!emailConfirmed) {
    redirect("/onboarding?error=email_not_confirmed");
  }

  const service = createServiceRoleClient();
  const canJoin = await assertUserCanRequestJoin(service, user.id, user.email ?? null);
  if (!canJoin.ok) {
    redirect("/onboarding/join?error=already_member");
  }

  const metadata = user.user_metadata ?? {};
  const requesterName = [metadata.first_name, metadata.last_name]
    .filter((v) => typeof v === "string" && v.trim())
    .join(" ")
    .trim() || user.email || "User";

  const locale = await getAppLocale();
  const result = await createWorkspaceJoinRequest(service, {
    userId: user.id,
    userEmail: user.email ?? null,
    workspaceSlug,
    message,
    locale,
  });

  if (!result.ok) {
    redirect(`/onboarding/join?error=${result.error}`);
  }

  const adminEmails = await listWorkspaceAdminEmails(service, result.organizationId);
  await sendJoinRequestAdminNotificationEmail({
    adminEmails,
    requesterName,
    requesterEmail: user.email ?? null,
    workspaceName: result.organizationName,
    message: message || null,
    locale,
  });

  redirect("/onboarding/join?notice=join_pending");
}


export async function signOut(): Promise<void> {
  const supabase = await createClient();
  await supabase.auth.signOut();
  redirect("/login");
}

/** Clear seat/pricing cart then open the join path (join never pays). */
export async function enterJoinPathAction(): Promise<void> {
  await clearBillingIntent();
  const locale = (await getLocale()) as AppLocale;
  localizedRedirect({ href: "/onboarding/join", locale });
}
