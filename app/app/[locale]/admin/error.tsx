"use client";

import Link from "next/link";

import { Button } from "@/components/ui/button";

export default function AdminError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  const isConfig =
    error.message.includes("SUPABASE_SERVICE_ROLE_KEY") ||
    error.message.includes("SUPABASE_URL") ||
    error.message.includes("SUPABASE_ANON");

  return (
    <div className="flex min-h-[50vh] flex-col items-center justify-center px-[length:var(--space-6)] py-[length:var(--space-14)]">
      <div className="w-full max-w-[min(36rem,100%)] rounded-[length:var(--radius-md)] border border-[var(--border-1)] bg-[var(--surface-1)] p-[length:var(--space-8)]">
        <h1 className="text-[length:var(--text-xl)] font-semibold text-[var(--fg-1)]">
          Platform admin could not load
        </h1>
        <p className="mt-[length:var(--space-3)] text-[length:var(--text-sm)] leading-[var(--lh-normal)] text-[var(--fg-3)]">
          {isConfig
            ? "Server environment variables are missing or invalid on Vercel. Add the same Supabase keys you use locally, especially SUPABASE_SERVICE_ROLE_KEY."
            : error.message || "An unexpected server error occurred."}
        </p>
        {error.digest ? (
          <p className="mt-[length:var(--space-4)] font-mono text-[length:var(--text-xs)] text-[var(--fg-4)]">
            Reference: {error.digest}
          </p>
        ) : null}
        <div className="mt-[length:var(--space-6)] flex flex-wrap gap-[length:var(--space-3)]">
          <Button type="button" onClick={() => reset()}>
            Try again
          </Button>
          <Button asChild variant="secondary">
            <Link href="/">Back to home</Link>
          </Button>
        </div>
      </div>
    </div>
  );
}
