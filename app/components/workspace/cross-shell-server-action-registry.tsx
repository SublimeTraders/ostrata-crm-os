"use client";

/**
 * Soft navigation posts Server Actions to the *current* URL. Prefetch loaders on
 * Operations (and similar shells) may still be in flight after navigating to
 * Admin / Billing / etc. Register those action modules here so Next can resolve
 * them on any authenticated route instead of returning a non-RSC 200
 * ("An unexpected response was received from the server.").
 */
import { getEmailComposeGmailStatusAction } from "@/app/[locale]/dashboard/operations/email-compose-actions";
import { getPilotAccessContextAction } from "@/app/[locale]/dashboard/operations/actions";
import { listOperationsStandardViewShortcutsAction } from "@/app/[locale]/dashboard/views/standard-actions";
import {
  createBillingCheckoutAction,
  createOnboardingCheckoutAction,
} from "@/app/[locale]/dashboard/(configure)/billing/actions";
import { claimOwnSeatAction } from "@/app/[locale]/dashboard/claim-seat-action";

void getEmailComposeGmailStatusAction;
void getPilotAccessContextAction;
void listOperationsStandardViewShortcutsAction;
void createBillingCheckoutAction;
void createOnboardingCheckoutAction;
void claimOwnSeatAction;

export function CrossShellServerActionRegistry() {
  return null;
}
