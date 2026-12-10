import { getTranslations } from "next-intl/server";
import { redirect } from "next/navigation";

import { signInWithPassword } from "./actions";
import { isPlatformSignupEnabled } from "@/lib/admin/platform-settings";
import { getTenantAccessBlockReason } from "@/lib/access-control";
import { resolveSafeNextPath } from "@/lib/auth/safe-next-url";
import { resolvePostAuthRedirectPath } from "@/lib/auth/post-auth-routing";
import { createClient } from "@/lib/supabase/server";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Link } from "@/i18n/navigation";

const LOGIN_ERROR_CODES = [
  "missing",
  "credentials",
  "callback",
  "missing_code",
  "oauth_start",
  "oauth_link_conflict",
  "unknown",
  "signup_disabled",
  "inactive",
  "org_inactive",
] as const;

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string; notice?: string; next?: string }>;
}) {
  const t = await getTranslations("auth");
  const tErrors = await getTranslations("auth.errors");

  const params = await searchParams;
  const nextPath = resolveSafeNextPath(params.next);

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (user) {
    const block = await getTenantAccessBlockReason(supabase, user.id);
    if (block) {
      await supabase.auth.signOut();
      redirect(`/login?error=${block}`);
    }

    redirect(nextPath ?? (await resolvePostAuthRedirectPath(supabase, user.id)));
  }

  const signupEnabled = await isPlatformSignupEnabled();
  const errorMessage = params.error
    ? LOGIN_ERROR_CODES.includes(params.error as (typeof LOGIN_ERROR_CODES)[number])
      ? tErrors(params.error as (typeof LOGIN_ERROR_CODES)[number])
      : tErrors("unknown")
    : null;

  return (
    <section
      className="flex flex-1 flex-col items-center justify-center px-[length:var(--space-6)] py-[length:var(--space-14)] sm:px-[length:var(--space-10)] md:py-[length:var(--space-20)]"
      aria-labelledby="login-title"
    >
      <div className="w-full max-w-[min(26rem,100%)]">
        <header className="mb-[length:var(--space-10)] text-center md:mb-[length:var(--space-12)]">
          <p className="mb-[length:var(--space-3)] font-semibold uppercase tracking-[length:var(--tracking-caps)] text-[length:var(--text-2xs)] text-[var(--fg-3)]">
            {t("account")}
          </p>
          <h1
            id="login-title"
            className="text-[length:var(--text-3xl)] font-semibold leading-[var(--lh-snug)] tracking-[var(--tracking-snug)] text-foreground"
          >
            {t("loginTitle")}
          </h1>
          <div
            className="mx-auto mt-[length:var(--space-4)] h-px w-10 bg-[var(--accent)] opacity-[0.85]"
            aria-hidden="true"
          />
          <p className="mx-auto mt-[length:var(--space-6)] max-w-[34ch] text-[length:var(--text-sm)] leading-[var(--lh-normal)] text-muted-foreground">
            {t("loginSubtitle")}
          </p>
        </header>

        <div className="rounded-[length:var(--radius-md)] border border-[var(--border-1)] bg-[var(--surface-1)] p-[length:var(--space-7)] md:p-[length:var(--space-8)]">
          <form action="/auth/google" method="get" className="mb-[length:var(--space-4)]">
            <Button
              type="submit"
              variant="secondary"
              size="lg"
              className="h-10 w-full [&_svg]:size-5"
            >
              <svg className="size-5 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
                <path
                  fill="#4285F4"
                  d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
                />
                <path
                  fill="#34A853"
                  d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
                />
                <path
                  fill="#FBBC05"
                  d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z"
                />
                <path
                  fill="#EA4335"
                  d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"
                />
              </svg>
              {t("continueWithGoogle")}
            </Button>
          </form>
          <p className="mb-[length:var(--space-4)] text-center text-[length:var(--text-xs)] text-[var(--fg-4)]">
            {t("continueWithEmail")}
          </p>
          <form
            action={signInWithPassword}
            className="flex flex-col gap-[length:var(--space-6)]"
          >
            {nextPath ? <input type="hidden" name="next" value={nextPath} /> : null}
            {errorMessage ? (
              <div
                role="alert"
                className="rounded-[length:var(--radius-sm)] border border-[color-mix(in_oklch,var(--danger)_45%,var(--border-1))] bg-[color-mix(in_oklch,var(--danger)_10%,var(--surface-2))] px-[length:var(--space-3)] py-[length:var(--space-3)] text-[length:var(--text-sm)] leading-[var(--lh-normal)] text-[var(--danger)]"
              >
                {errorMessage}
              </div>
            ) : null}
            <div className="flex flex-col gap-[length:var(--space-2)]">
              <Label htmlFor="email">{t("email")}</Label>
              <Input
                id="email"
                name="email"
                type="email"
                autoComplete="email"
                required
                placeholder={t("emailPlaceholder")}
                className="h-10 text-[length:var(--text-md)]"
              />
            </div>

            <div className="flex flex-col gap-[length:var(--space-2)]">
              <Label htmlFor="password">{t("password")}</Label>
              <Input
                id="password"
                name="password"
                type="password"
                autoComplete="current-password"
                required
                className="h-10 text-[length:var(--text-md)]"
              />
              <p className="text-right">
                <Link
                  href="/forgot-password"
                  className="text-[length:var(--text-xs)] text-[var(--fg-3)] underline underline-offset-[3px] transition-colors duration-[length:var(--dur-fast)] ease-[var(--ease-out-quart)] hover:text-[var(--fg-2)] motion-reduce:transition-none"
                >
                  {t("forgotPassword")}
                </Link>
              </p>
            </div>

            <div className="pt-[length:var(--space-1)]">
              <Button type="submit" size="lg" className="h-10 w-full">
                {t("continue")}
              </Button>
            </div>
          </form>
        </div>

        {signupEnabled ? (
          <p className="mx-auto mt-[length:var(--space-8)] max-w-[34ch] text-center text-[length:var(--text-sm)] leading-[var(--lh-normal)] text-[var(--fg-4)]">
            {t("newHere")}{" "}
            <Link
              href="/register"
              className="text-[var(--fg-3)] underline underline-offset-[3px] transition-colors duration-[length:var(--dur-fast)] ease-[var(--ease-out-quart)] hover:text-[var(--fg-2)] motion-reduce:transition-none"
            >
              {t("createAnAccount")}
            </Link>
          </p>
        ) : null}

        <p className="mx-auto mt-[length:var(--space-5)] max-w-[34ch] text-center text-[length:var(--text-xs)] leading-[var(--lh-normal)] text-[var(--fg-4)]">
          {t("postLoginNote")}
        </p>

        <p className="mt-[length:var(--space-6)] text-center text-[length:var(--text-xs)] text-[var(--fg-4)]">
          <Link
            href="/"
            className="text-[var(--fg-3)] underline underline-offset-[3px] transition-colors duration-[length:var(--dur-fast)] ease-[var(--ease-out-quart)] hover:text-[var(--fg-2)] motion-reduce:transition-none"
          >
            {t("backToHome")}
          </Link>
        </p>
      </div>
    </section>
  );
}
