import { redirect } from "next/navigation";

import { RegisterVerifiedSuccess } from "@/app/[locale]/register/verified/success";
import {
  POST_AUTH_APP_PATH,
  POST_AUTH_ONBOARDING_PATH,
} from "@/lib/auth/post-auth-routing";
import { createClient } from "@/lib/supabase/server";

export default async function RegisterVerifiedPage() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    redirect("/login?error=callback");
  }

  const { data: membership } = await supabase
    .from("organization_members")
    .select("organization_id")
    .eq("user_id", user.id)
    .maybeSingle();

  if (membership) {
    redirect(POST_AUTH_APP_PATH);
  }

  return (
    <section
      className="flex flex-1 flex-col items-center justify-center px-[length:var(--space-6)] py-[length:var(--space-14)] sm:px-[length:var(--space-10)] md:py-[length:var(--space-20)]"
      aria-labelledby="register-verified-title"
    >
      <div className="w-full max-w-[min(26rem,100%)] rounded-[length:var(--radius-md)] border border-[var(--border-1)] bg-[var(--surface-1)] p-[length:var(--space-7)] md:p-[length:var(--space-8)]">
        <h1 id="register-verified-title" className="sr-only">
          Email verified
        </h1>
        <RegisterVerifiedSuccess redirectTo={POST_AUTH_ONBOARDING_PATH} />
      </div>
    </section>
  );
}
