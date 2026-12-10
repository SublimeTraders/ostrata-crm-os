import type { SupabaseClient } from "@supabase/supabase-js";

export type OrgBillingStatus =
  | "trialing"
  | "active"
  | "past_due"
  | "unpaid"
  | "canceled"
  | "incomplete"
  | "incomplete_expired"
  | "paused"
  | null;

export type OrganizationBillingState = {
  organizationId: string;
  stripeCustomerId: string | null;
  stripeSubscriptionId: string | null;
  billingStatus: OrgBillingStatus;
  billingInterval: "month" | "year" | null;
  billingSeatQuantity: number | null;
  billingPeriodEnd: string | null;
  billingTrialEnd: string | null;
  ownerUserId: string | null;
  /** True when org was created on Free CRM (3 free seats). */
  freeSeatPool: boolean;
};

function asInterval(value: unknown): "month" | "year" | null {
  return value === "month" || value === "year" ? value : null;
}

function asStatus(value: unknown): OrgBillingStatus {
  if (typeof value !== "string" || !value) {
    return null;
  }
  return value as OrgBillingStatus;
}

export async function getOrganizationBillingState(
  supabase: SupabaseClient,
  organizationId: string,
): Promise<OrganizationBillingState | null> {
  const [{ data: org, error }, { data: owner }] = await Promise.all([
    supabase
      .from("organizations")
      .select(
        "id, stripe_customer_id, stripe_subscription_id, billing_status, billing_interval, billing_seat_quantity, billing_period_end, billing_trial_end, free_seat_pool",
      )
      .eq("id", organizationId)
      .maybeSingle(),
    supabase
      .from("organization_members")
      .select("user_id")
      .eq("organization_id", organizationId)
      .eq("role", "owner")
      .maybeSingle(),
  ]);

  if (error || !org) {
    if (error) {
      console.error("[org-billing] get", error);
    }
    return null;
  }

  return {
    organizationId: org.id as string,
    stripeCustomerId: (org.stripe_customer_id as string | null) ?? null,
    stripeSubscriptionId: (org.stripe_subscription_id as string | null) ?? null,
    billingStatus: asStatus(org.billing_status),
    billingInterval: asInterval(org.billing_interval),
    billingSeatQuantity:
      typeof org.billing_seat_quantity === "number" ? org.billing_seat_quantity : null,
    billingPeriodEnd: (org.billing_period_end as string | null) ?? null,
    billingTrialEnd: (org.billing_trial_end as string | null) ?? null,
    ownerUserId: (owner?.user_id as string | null) ?? null,
    freeSeatPool: Boolean(
      (org as { free_seat_pool?: boolean | null }).free_seat_pool,
    ),
  };
}

export function isBillingAccessLocked(status: OrgBillingStatus): boolean {
  return status === "past_due";
}

export function isBillingSubscriptionHealthy(status: OrgBillingStatus): boolean {
  return status === "trialing" || status === "active";
}

/**
 * True when a Stripe subscription lapsed and paid seats were revoked.
 * Null (never subscribed) is fine — platform-granted / legacy seats still work.
 */
export function needsSubscription(status: OrgBillingStatus): boolean {
  return (
    status === "canceled" ||
    status === "unpaid" ||
    status === "incomplete_expired"
  );
}

/** Show self-serve checkout (never subscribed, or after paid plan lapsed). */
export function canStartSeatSubscription(status: OrgBillingStatus): boolean {
  return status == null || needsSubscription(status);
}

/**
 * Platform-admin view of where a workspace stands in the subscription funnel.
 * Distinct from Frozen (`is_active`) — that is a separate freeze flag.
 */
export type WorkspaceLifecycleStatus =
  | "never_subscribed"
  | "platform_seats"
  | "incomplete"
  | "incomplete_expired"
  | "trialing"
  | "active"
  | "past_due"
  | "canceled"
  | "unpaid"
  | "paused";

export type WorkspaceLifecycleInput = {
  billingStatus: OrgBillingStatus;
  stripeSubscriptionId?: string | null;
  /** Active seat pool size (expires_at null or future). */
  seatTotal: number;
};

export function deriveWorkspaceLifecycle(
  input: WorkspaceLifecycleInput,
): WorkspaceLifecycleStatus {
  const status = input.billingStatus;

  if (status === "trialing") return "trialing";
  if (status === "active") return "active";
  if (status === "past_due") return "past_due";
  if (status === "canceled") return "canceled";
  if (status === "unpaid") return "unpaid";
  if (status === "paused") return "paused";
  if (status === "incomplete") return "incomplete";
  if (status === "incomplete_expired") return "incomplete_expired";

  // null / unknown — never completed a healthy Stripe plan
  if (input.stripeSubscriptionId) {
    // Sub id without a mapped status: mid-checkout / webhook lag
    return "incomplete";
  }
  if (input.seatTotal > 0) {
    return "platform_seats";
  }
  return "never_subscribed";
}

export function workspaceLifecycleLabel(
  status: WorkspaceLifecycleStatus,
): string {
  switch (status) {
    case "never_subscribed":
      return "Never subscribed";
    case "platform_seats":
      return "Platform seats";
    case "incomplete":
      return "Checkout incomplete";
    case "incomplete_expired":
      return "Checkout expired";
    case "trialing":
      return "Trial";
    case "active":
      return "Active";
    case "past_due":
      return "Past due";
    case "canceled":
      return "Canceled";
    case "unpaid":
      return "Unpaid";
    case "paused":
      return "Paused";
  }
}

export async function updateOrganizationBillingFields(
  supabase: SupabaseClient,
  organizationId: string,
  fields: {
    stripeCustomerId?: string | null;
    stripeSubscriptionId?: string | null;
    billingStatus?: OrgBillingStatus;
    billingInterval?: "month" | "year" | null;
    billingSeatQuantity?: number | null;
    billingPeriodEnd?: string | null;
    billingTrialEnd?: string | null;
  },
): Promise<boolean> {
  const patch: Record<string, unknown> = {};
  if ("stripeCustomerId" in fields) {
    patch.stripe_customer_id = fields.stripeCustomerId;
  }
  if ("stripeSubscriptionId" in fields) {
    patch.stripe_subscription_id = fields.stripeSubscriptionId;
  }
  if ("billingStatus" in fields) {
    patch.billing_status = fields.billingStatus;
  }
  if ("billingInterval" in fields) {
    patch.billing_interval = fields.billingInterval;
  }
  if ("billingSeatQuantity" in fields) {
    patch.billing_seat_quantity = fields.billingSeatQuantity;
  }
  if ("billingPeriodEnd" in fields) {
    patch.billing_period_end = fields.billingPeriodEnd;
  }
  if ("billingTrialEnd" in fields) {
    patch.billing_trial_end = fields.billingTrialEnd;
  }

  if (Object.keys(patch).length === 0) {
    return true;
  }

  const { error } = await supabase
    .from("organizations")
    .update(patch)
    .eq("id", organizationId);

  if (error) {
    console.error("[org-billing] update", error);
    return false;
  }
  return true;
}

export async function findOrganizationIdByStripeCustomer(
  supabase: SupabaseClient,
  customerId: string,
): Promise<string | null> {
  const { data, error } = await supabase
    .from("organizations")
    .select("id")
    .eq("stripe_customer_id", customerId)
    .maybeSingle();
  if (error) {
    console.error("[org-billing] by customer", error);
    return null;
  }
  return (data?.id as string | null) ?? null;
}

export async function findOrganizationIdByStripeSubscription(
  supabase: SupabaseClient,
  subscriptionId: string,
): Promise<string | null> {
  const { data, error } = await supabase
    .from("organizations")
    .select("id")
    .eq("stripe_subscription_id", subscriptionId)
    .maybeSingle();
  if (error) {
    console.error("[org-billing] by subscription", error);
    return null;
  }
  return (data?.id as string | null) ?? null;
}
