import type { User } from "@supabase/supabase-js";

export type EmailConfirmationStatus = "confirmed" | "pending";

/** Whether the auth user has verified their email (sign-up complete). */
export function getEmailConfirmationStatus(user: User): EmailConfirmationStatus {
  if (user.email_confirmed_at) {
    return "confirmed";
  }
  return "pending";
}
