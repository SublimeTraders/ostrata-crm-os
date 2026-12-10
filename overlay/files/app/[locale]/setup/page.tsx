import { redirect } from "next/navigation";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { isSetupComplete } from "@/lib/setup/is-setup-complete";

import { completeInitialSetup } from "./actions";

export default async function SetupPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string }>;
}) {
  if (await isSetupComplete()) {
    redirect("/login");
  }

  const params = await searchParams;
  const errorMessage =
    params.error === "invalid_input"
      ? "Check email, password (min 8 characters), and instance name."
      : params.error === "email_taken"
        ? "That email is already registered."
        : params.error === "unknown"
          ? "Setup failed. Check server logs and Supabase credentials."
          : null;

  return (
    <section
      className="flex flex-1 flex-col items-center justify-center px-[length:var(--space-6)] py-[length:var(--space-14)] sm:px-[length:var(--space-10)]"
      aria-labelledby="setup-title"
    >
      <div className="w-full max-w-[min(26rem,100%)]">
        <header className="mb-[length:var(--space-10)] text-center">
          <p className="mb-[length:var(--space-3)] font-semibold uppercase tracking-[length:var(--tracking-caps)] text-[length:var(--text-2xs)] text-[var(--fg-3)]">
            Ostrata CRM OS
          </p>
          <h1
            id="setup-title"
            className="text-[length:var(--text-3xl)] font-semibold leading-[var(--lh-snug)] tracking-[var(--tracking-snug)] text-foreground"
          >
            Initial setup
          </h1>
          <p className="mt-[length:var(--space-3)] text-[length:var(--text-sm)] text-[var(--fg-2)]">
            Create the first platform admin for this self-hosted instance.
          </p>
        </header>

        {errorMessage ? (
          <p
            className="mb-[length:var(--space-6)] rounded-[length:var(--radius-2)] border border-destructive/30 bg-destructive/5 px-[length:var(--space-4)] py-[length:var(--space-3)] text-[length:var(--text-sm)] text-[var(--fg-1)]"
            role="alert"
          >
            {errorMessage}
          </p>
        ) : null}

        <form
          className="flex flex-col gap-[length:var(--space-5)]"
          action={completeInitialSetup}
        >
          <div className="flex flex-col gap-[length:var(--space-2)]">
            <Label htmlFor="instanceName">Instance name</Label>
            <Input
              id="instanceName"
              name="instanceName"
              type="text"
              required
              autoComplete="organization"
              placeholder="Acme CRM"
            />
          </div>
          <div className="flex flex-col gap-[length:var(--space-2)]">
            <Label htmlFor="email">Admin email</Label>
            <Input
              id="email"
              name="email"
              type="email"
              required
              autoComplete="username"
              placeholder="admin@example.com"
            />
          </div>
          <div className="flex flex-col gap-[length:var(--space-2)]">
            <Label htmlFor="password">Password</Label>
            <Input
              id="password"
              name="password"
              type="password"
              required
              minLength={8}
              autoComplete="new-password"
            />
          </div>
          <Button type="submit" className="mt-[length:var(--space-2)] w-full">
            Create admin
          </Button>
        </form>
      </div>
    </section>
  );
}
