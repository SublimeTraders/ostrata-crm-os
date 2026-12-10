import { redirect } from "next/navigation";

/**
 * Trials removed — Free CRM provisions seats on create.
 * Keep the route so old links / bookmarks land in the product.
 */
export default function OnboardingTrialPage() {
  redirect("/dashboard/operations");
}
