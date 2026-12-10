import { AdminServerError } from "@/components/admin/admin-server-error";
import {
  PlatformAccountsTable,
  type PlatformAccountRow,
  type PlatformWorkspaceMembership,
} from "@/components/admin/platform-accounts-table";
import { PlatformAdminPageHeader } from "@/components/admin/platform-admin-page-header";
import { PlatformAdminPageShell } from "@/components/admin/platform-admin-page-shell";
import { PlatformSignupSwitch } from "@/components/admin/platform-signup-switch";
import { isPlatformSignupEnabled } from "@/lib/admin/platform-settings";
import { getEmailConfirmationStatus } from "@/lib/admin/auth-user-status";
import { getAuthProvidersFromUser } from "@/lib/admin/auth-user-providers";
import type { WorkspaceAdminMembership } from "@/lib/admin/delete-user";
import { listAllAuthUsers } from "@/lib/admin/auth-users";
import { loadVerifiedTotpUserIds } from "@/lib/admin/user-mfa-admin";
import { requirePlatformAdminPage } from "@/lib/admin/require-platform-admin";
import { getAuthRedirectOrigin } from "@/lib/auth/redirect-origin";
import { listPendingInvitesForEmails } from "@/lib/workspace/member-invites";
import { readNamesFromUserMetadata } from "@/lib/workspace/organization-member-profile";
import { tryCreateServiceRoleClient } from "@/lib/supabase/try-service-role-client";

export const metadata = {
  title: "Accounts — Platform",
};

export const dynamic = "force-dynamic";

const WORKSPACE_ADMIN_ROLES = new Set(["owner", "admin"]);

function parseOrgName(
  organizations: { name: string } | { name: string }[] | null,
): string | null {
  if (!organizations) {
    return null;
  }
  if (Array.isArray(organizations)) {
    return organizations[0]?.name ?? null;
  }
  return organizations.name;
}

export default async function PlatformAccountsPage() {
  const { userId: currentUserId } = await requirePlatformAdminPage("accounts");

  const serviceResult = tryCreateServiceRoleClient();

  if (!serviceResult.ok) {
    return (
      <PlatformAdminPageShell>
        <PlatformAdminPageHeader
          eyebrow="Auth"
          title="Accounts"
          description="Platform-wide sign-in access."
        />
        <AdminServerError
          title="Configuration required"
          message={serviceResult.message}
          hint="In Vercel → Project → Settings → Environment Variables, add SUPABASE_SERVICE_ROLE_KEY. Redeploy after saving."
        />
      </PlatformAdminPageShell>
    );
  }

  const service = serviceResult.client;

  let authUsers;
  let signupEnabled: boolean;
  let resolvedOrigin: string | null;

  try {
    [authUsers, signupEnabled, resolvedOrigin] = await Promise.all([
      listAllAuthUsers(service),
      isPlatformSignupEnabled(service),
      getAuthRedirectOrigin(),
    ]);
  } catch (err) {
    console.error("[admin/accounts] listUsers", err);
    return (
      <PlatformAdminPageShell>
        <PlatformAdminPageHeader eyebrow="Auth" title="Accounts" description="" />
        <AdminServerError
          title="Could not load auth users"
          message={err instanceof Error ? err.message : "Auth admin API failed."}
          hint="Confirm SUPABASE_SERVICE_ROLE_KEY is the service_role secret (not the anon key)."
        />
      </PlatformAdminPageShell>
    );
  }

  const [profilesResult, membershipsResult, platformAdminsResult] = await Promise.all([
    service.from("profiles").select("user_id, status"),
    service
      .from("organization_members")
      .select("user_id, organization_id, role, first_name, last_name, organizations(name)"),
    service.from("platform_admins").select("user_id"),
  ]);

  const queryError =
    profilesResult.error ??
    membershipsResult.error ??
    platformAdminsResult.error;

  if (queryError) {
    console.error("[admin/accounts] query", queryError);
    return (
      <PlatformAdminPageShell>
        <PlatformAdminPageHeader eyebrow="Auth" title="Accounts" description="" />
        <AdminServerError
          title="Could not load account data"
          message={queryError.message}
          hint="Check that profiles, organization_members, and platform_admins exist in this Supabase project."
        />
      </PlatformAdminPageShell>
    );
  }

  const statusByUser = new Map(
    (profilesResult.data ?? []).map((p) => [p.user_id, p.status as "active" | "inactive"]),
  );

  const platformAdminIds = new Set(
    (platformAdminsResult.data ?? []).map((p) => p.user_id),
  );

  const membershipsByUser = new Map<string, PlatformWorkspaceMembership[]>();
  const adminMembershipsByUser = new Map<string, WorkspaceAdminMembership[]>();
  const memberNamesByUser = new Map<string, { firstName: string; lastName: string }>();

  for (const row of membershipsResult.data ?? []) {
    const name = parseOrgName(
      row.organizations as { name: string } | { name: string }[] | null,
    );
    if (!name) {
      continue;
    }

    const membership: PlatformWorkspaceMembership = {
      organizationId: row.organization_id,
      organizationName: name,
      role: row.role,
    };
    const existing = membershipsByUser.get(row.user_id) ?? [];
    existing.push(membership);
    membershipsByUser.set(row.user_id, existing);

    if (WORKSPACE_ADMIN_ROLES.has(row.role)) {
      const adminMembership: WorkspaceAdminMembership = {
        organizationId: row.organization_id,
        organizationName: name,
        role: row.role as "owner" | "admin",
      };
      const adminExisting = adminMembershipsByUser.get(row.user_id) ?? [];
      adminExisting.push(adminMembership);
      adminMembershipsByUser.set(row.user_id, adminExisting);
    }

    const memberFirst = typeof row.first_name === "string" ? row.first_name.trim() : "";
    const memberLast = typeof row.last_name === "string" ? row.last_name.trim() : "";
    if ((memberFirst || memberLast) && !memberNamesByUser.has(row.user_id)) {
      memberNamesByUser.set(row.user_id, {
        firstName: memberFirst,
        lastName: memberLast,
      });
    }
  }

  const origin = resolvedOrigin ?? "";
  const inviteEmails = authUsers
    .map((u) => u.email?.trim().toLowerCase())
    .filter((email): email is string => Boolean(email));
  const [pendingInvitesByEmail, verifiedTotpUserIds] = await Promise.all([
    origin
      ? listPendingInvitesForEmails(service, inviteEmails, origin)
      : Promise.resolve(new Map()),
    loadVerifiedTotpUserIds(
      service,
      authUsers.map((u) => u.id),
    ),
  ]);

  const rows: PlatformAccountRow[] = authUsers.map((u) => {
    const metaNames = readNamesFromUserMetadata({
      user_metadata: u.user_metadata,
      email: u.email,
    });
    const memberNames = memberNamesByUser.get(u.id);
    const firstName = memberNames?.firstName || metaNames.firstName;
    const lastName = memberNames?.lastName || metaNames.lastName;
    const displayName = [firstName, lastName].filter(Boolean).join(" ").trim() ||
      u.email ||
      u.id.slice(0, 8);

    return {
      id: u.id,
      email: u.email ?? null,
      displayName,
      firstName,
      lastName,
      authProviders: getAuthProvidersFromUser(u),
      status: statusByUser.get(u.id) ?? "active",
      emailConfirmation: getEmailConfirmationStatus(u),
      isPlatformAdmin: platformAdminIds.has(u.id),
      createdAt: u.created_at ?? null,
      lastSignInAt: u.last_sign_in_at ?? null,
      workspaceMemberships: membershipsByUser.get(u.id) ?? [],
      workspaceAdminMemberships: adminMembershipsByUser.get(u.id) ?? [],
      pendingWorkspaceInvites:
        pendingInvitesByEmail.get(u.email?.trim().toLowerCase() ?? "") ?? [],
      totpMfaEnrolled: verifiedTotpUserIds.has(u.id),
    };
  });

  rows.sort((a, b) => {
    if (a.emailConfirmation === "pending" && b.emailConfirmation !== "pending") {
      return -1;
    }
    if (b.emailConfirmation === "pending" && a.emailConfirmation !== "pending") {
      return 1;
    }
    return (a.email ?? "").localeCompare(b.email ?? "");
  });

  return (
    <PlatformAdminPageShell>
      <PlatformAdminPageHeader
        eyebrow="Auth"
        title="Accounts"
        description="All auth accounts with signup names, workspaces, and confirmation status. Delete removes the auth record; you can optionally remove workspaces where they are owner or admin."
      />

      <section
        aria-labelledby="signup-policy-heading"
        className="platform-admin-section"
      >
        <h2
          id="signup-policy-heading"
          className="text-[length:var(--text-2xs)] font-semibold uppercase tracking-[length:var(--tracking-caps)] text-[var(--fg-3)]"
        >
          Signup policy
        </h2>
        <PlatformSignupSwitch checked={signupEnabled} />
      </section>

      <section
        aria-labelledby="accounts-list-heading"
        className="platform-admin-section"
      >
        <h2
          id="accounts-list-heading"
          className="text-[length:var(--text-2xs)] font-semibold uppercase tracking-[length:var(--tracking-caps)] text-[var(--fg-3)]"
        >
          All accounts
        </h2>
        <PlatformAccountsTable rows={rows} currentUserId={currentUserId} />
      </section>
    </PlatformAdminPageShell>
  );
}
