"use client";

/**
 * Ostrata CRM OS stub — billing lock / subscribe banners are hidden.
 */
import type { OrgBillingStatus } from "@/lib/billing/organization-billing";

type BillingAccessBannerProps = {
  billingStatus: OrgBillingStatus;
  isWorkspaceAdmin: boolean;
};

export function BillingAccessBanner(_props: BillingAccessBannerProps) {
  return null;
}
