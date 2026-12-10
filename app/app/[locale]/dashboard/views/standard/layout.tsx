import type { ReactNode } from "react";

import { getStandardViewsBootstrapAction } from "@/app/[locale]/dashboard/views/standard-actions";
import { StandardViewsBootstrapProvider } from "@/components/standard-views/standard-views-app";

import "@/app/admin-platform.css";
import "@/app/operations.css";

export const dynamic = "force-dynamic";

/**
 * Bootstrap once in the layout so switching `/standard` ↔ `/standard/[viewId]`
 * does not re-run ensure/seed work. The app shell lives in the page so the
 * server `viewId` param is available on refresh.
 */
export default async function StandardViewsLayout({
  children,
}: {
  children: ReactNode;
}) {
  const bootstrap = await getStandardViewsBootstrapAction();

  if (!bootstrap.ok) {
    return (
      <main className="p-[length:var(--space-6)]">
        <p className="text-[var(--danger)]" role="alert">
          {bootstrap.error}
        </p>
      </main>
    );
  }

  return (
    <StandardViewsBootstrapProvider bootstrap={bootstrap.data}>
      {children}
    </StandardViewsBootstrapProvider>
  );
}
