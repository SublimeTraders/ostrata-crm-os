import { AdminServerError } from "@/components/admin/admin-server-error";
import { CreateOrganizationForm } from "@/components/admin/create-organization-form";
import { InviteWorkspaceOwnerForm } from "@/components/admin/invite-workspace-owner-form";
import { OrganizationsTable } from "@/components/admin/organizations-table";
import {
  PlatformOwnerInvitesTable,
  type PlatformOwnerInviteTableRow,
} from "@/components/admin/platform-owner-invites-table";
import { PlatformAdminPageHeader } from "@/components/admin/platform-admin-page-header";
import { PlatformAdminPageShell } from "@/components/admin/platform-admin-page-shell";
import { PlatformAiPresetControl } from "@/components/admin/platform-ai-preset-control";
import { isAiGatewayEnabled } from "@/lib/ai/gateway";
import { getPlatformAiQualityPreset } from "@/lib/ai/resolve-quality-preset";
import { estimatePilotTokenCostUsd } from "@/lib/ai/pilot-model-pricing";
import { normalizePilotAiModelId } from "@/lib/ai/pilot-models";
import { enrichAdminOrgListRows } from "@/lib/admin/organization-admin-list";
import { buildOwnerInviteUrl } from "@/lib/admin/build-owner-invite-url";
import { listPlatformOwnerInvites } from "@/lib/admin/platform-owner-invite-row";
import { getAuthRedirectOrigin } from "@/lib/auth/redirect-origin";
import { requirePlatformAdminPage } from "@/lib/admin/require-platform-admin";
import { tryCreateServiceRoleClient } from "@/lib/supabase/try-service-role-client";

export const metadata = {
  title: "Organizations — Platform",
};

export const dynamic = "force-dynamic";

export default async function PlatformOrganizationsPage() {
  await requirePlatformAdminPage("organizations");
  const serviceResult = tryCreateServiceRoleClient();

  if (!serviceResult.ok) {
    return (
      <PlatformAdminPageShell>
        <PlatformAdminPageHeader
          eyebrow="Tenants"
          title="Organizations"
          description="Create workspaces for new tenants or manage existing ones."
        />
        <AdminServerError
          title="Configuration required"
          message={serviceResult.message}
          hint="In Vercel → Project → Settings → Environment Variables, add SUPABASE_SERVICE_ROLE_KEY (service role secret from Supabase → Settings → API). Redeploy after saving."
        />
      </PlatformAdminPageShell>
    );
  }

  const service = serviceResult.client;

  const originPromise = getAuthRedirectOrigin();

  const since30 = (() => {
    const d = new Date();
    d.setUTCDate(d.getUTCDate() - 29);
    return d.toISOString().slice(0, 10);
  })();

  const [orgsResult, invitesResult, usageResult, resolvedOrigin, platformPreset] =
    await Promise.all([
      service
        .from("organizations")
        .select(
          "id, name, ai_model, live_view_model, live_view_model_mode, router_model, router_model_mode, ai_quality_preset, is_active, created_at, billing_status, billing_interval, billing_seat_quantity, billing_period_end, billing_trial_end, stripe_subscription_id, trial_type, trial_suspended_at, trial_scheduled_deletion_at",
        )
        .order("created_at", { ascending: false }),
      listPlatformOwnerInvites(service).catch((inviteError) => {
        console.error("[admin/organizations] owner invites", inviteError);
        return [] as Awaited<ReturnType<typeof listPlatformOwnerInvites>>;
      }),
      service
        .from("organization_ai_usage_daily")
        .select("organization_id, model_id, input_tokens, output_tokens")
        .gte("usage_date", since30),
      originPromise,
      getPlatformAiQualityPreset(),
    ]);

  const { data: orgsRaw, error: orgError } = orgsResult;

  if (orgError) {
    console.error("[admin/organizations]", orgError);
    return (
      <PlatformAdminPageShell>
        <PlatformAdminPageHeader
          eyebrow="Tenants"
          title="Organizations"
          description="Create workspaces for new tenants or manage existing ones."
        />
        <AdminServerError
          title="Could not load workspaces"
          message={orgError.message}
          hint="Verify the service role key targets the same Supabase project as NEXT_PUBLIC_SUPABASE_URL."
        />
      </PlatformAdminPageShell>
    );
  }

  // 30-day estimated spend per org, each usage bucket costed at its own
  // model's list price (org model for pre-tracking "unknown" buckets).
  const orgModelById = new Map(
    (orgsRaw ?? []).map((o) => [o.id, normalizePilotAiModelId(o.ai_model ?? "")]),
  );
  const spendByOrg = new Map<string, number>();
  for (const row of usageResult.data ?? []) {
    const modelId =
      row.model_id && row.model_id !== "unknown"
        ? row.model_id
        : orgModelById.get(row.organization_id) ?? "unknown";
    const { usd } = estimatePilotTokenCostUsd({
      modelId,
      inputTokens: Number(row.input_tokens ?? 0),
      outputTokens: Number(row.output_tokens ?? 0),
    });
    spendByOrg.set(row.organization_id, (spendByOrg.get(row.organization_id) ?? 0) + usd);
  }

  const rows = await enrichAdminOrgListRows(service, orgsRaw ?? [], spendByOrg);

  const origin =
    resolvedOrigin ??
    process.env.NEXT_PUBLIC_SITE_URL?.trim().replace(/\/$/, "") ??
    "http://localhost:3000";

  const ownerInviteRows: PlatformOwnerInviteTableRow[] = invitesResult.map((invite) => ({
    ...invite,
    inviteUrl:
      invite.effectiveStatus === "pending"
        ? buildOwnerInviteUrl(origin, invite.token, invite.locale)
        : "",
  }));

  return (
    <PlatformAdminPageShell>
      <PlatformAdminPageHeader
        eyebrow="Tenants"
        title="Organizations"
        description="Subscription status, seats, and Pilot models per workspace. Open a workspace for people, billing detail, usage, and limits."
      />

      <section
        aria-labelledby="platform-ai-preset-heading"
        className="platform-admin-section"
      >
        <h2
          id="platform-ai-preset-heading"
          className="text-[length:var(--text-2xs)] font-semibold uppercase tracking-[length:var(--tracking-caps)] text-[var(--fg-3)]"
        >
          AI routing
        </h2>
        <PlatformAiPresetControl
          value={platformPreset}
          gatewayEnabled={isAiGatewayEnabled()}
        />
      </section>

      <InviteWorkspaceOwnerForm />

      <CreateOrganizationForm />

      <section
        aria-labelledby="owner-invites-heading"
        className="platform-admin-section"
      >
        <h2
          id="owner-invites-heading"
          className="text-[length:var(--text-2xs)] font-semibold uppercase tracking-[length:var(--tracking-caps)] text-[var(--fg-3)]"
        >
          Pending owner invites
        </h2>
        <PlatformOwnerInvitesTable rows={ownerInviteRows} />
      </section>

      <section
        aria-labelledby="organizations-list-heading"
        className="platform-admin-section"
      >
        <h2
          id="organizations-list-heading"
          className="text-[length:var(--text-2xs)] font-semibold uppercase tracking-[length:var(--tracking-caps)] text-[var(--fg-3)]"
        >
          All workspaces
        </h2>
        <OrganizationsTable
          rows={rows}
          platformPreset={platformPreset}
          gatewayEnabled={isAiGatewayEnabled()}
        />
      </section>
    </PlatformAdminPageShell>
  );
}
