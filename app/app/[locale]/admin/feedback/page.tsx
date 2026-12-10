import { AdminServerError } from "@/components/admin/admin-server-error";
import { PlatformFeedbackTicketsTable } from "@/components/admin/platform-feedback-tickets-table";
import { PlatformAdminPageHeader } from "@/components/admin/platform-admin-page-header";
import { PlatformAdminPageShell } from "@/components/admin/platform-admin-page-shell";
import { listPlatformFeedbackTickets } from "@/lib/platform-feedback/platform-feedback-service";
import { requirePlatformAdminPage } from "@/lib/admin/require-platform-admin";
import { tryCreateServiceRoleClient } from "@/lib/supabase/try-service-role-client";

export const metadata = {
  title: "Feedback and bugs — Platform",
};

export const dynamic = "force-dynamic";

export default async function PlatformFeedbackPage() {
  await requirePlatformAdminPage("feedback");
  const serviceResult = tryCreateServiceRoleClient();

  if (!serviceResult.ok) {
    return (
      <PlatformAdminPageShell>
        <PlatformAdminPageHeader
          eyebrow="Support"
          title="Feedback and bugs"
          description="Review user-submitted bug reports, feature requests, and other feedback."
        />
        <AdminServerError
          title="Configuration required"
          message={serviceResult.message}
          hint="Add SUPABASE_SERVICE_ROLE_KEY to load feedback tickets."
        />
      </PlatformAdminPageShell>
    );
  }

  let tickets;
  try {
    tickets = await listPlatformFeedbackTickets(serviceResult.client);
  } catch (error) {
    console.error("[admin/feedback]", error);
    return (
      <PlatformAdminPageShell>
        <PlatformAdminPageHeader
          eyebrow="Support"
          title="Feedback and bugs"
          description="Review user-submitted bug reports, feature requests, and other feedback."
        />
        <AdminServerError
          title="Could not load feedback"
          message="Failed to load feedback tickets."
        />
      </PlatformAdminPageShell>
    );
  }

  return (
    <PlatformAdminPageShell>
      <PlatformAdminPageHeader
        eyebrow="Support"
        title="Feedback and bugs"
        description="Search submissions, filter by type and priority, and update ticket status."
      />
      <section aria-labelledby="feedback-tickets-heading" className="platform-admin-section">
        <h2
          id="feedback-tickets-heading"
          className="text-[length:var(--text-2xs)] font-semibold uppercase tracking-[length:var(--tracking-caps)] text-[var(--fg-3)]"
        >
          All submissions
        </h2>
        <PlatformFeedbackTicketsTable tickets={tickets} />
      </section>
    </PlatformAdminPageShell>
  );
}
