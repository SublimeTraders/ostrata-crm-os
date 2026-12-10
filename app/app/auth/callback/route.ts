import { NextResponse } from "next/server";

import { findAuthUserByEmail } from "@/lib/admin/auth-users";
import { acceptPlatformAdminInviteWithOAuthUser } from "@/lib/admin/platform-admin-invites";
import { getPlatformAdminInviteByToken } from "@/lib/admin/platform-admin-invite-row";
import { splitRecipientName } from "@/lib/admin/split-recipient-name";
import { acceptPlatformOwnerInviteWithOAuthUser, getPlatformOwnerInviteByToken, splitRecipientName as splitOwnerRecipientName } from "@/lib/admin/platform-owner-invites";
import { getAuthRedirectOrigin } from "@/lib/auth/redirect-origin";
import {
  clearMemberInviteOAuthCookie,
  readMemberInviteOAuthCookie,
} from "@/lib/auth/member-invite-oauth";
import {
  clearPlatformAdminInviteOAuthCookie,
  readPlatformAdminInviteOAuthCookie,
} from "@/lib/auth/platform-admin-invite-oauth";
import { clearOwnerInviteOAuthCookie, readOwnerInviteOAuthCookie } from "@/lib/auth/owner-invite-oauth";
import {
  clearRegisterTermsOAuthCookie,
  readRegisterTermsOAuthCookie,
} from "@/lib/auth/register-terms-oauth";
import { resolvePostAuthRedirectPath } from "@/lib/auth/post-auth-routing";
import {
  TERMS_ACCEPTED_AT_METADATA,
  TERMS_ACCEPTED_VERSION_METADATA,
  termsAcceptanceMetadata,
} from "@/lib/legal/terms-acceptance";
import { createServiceRoleClient } from "@/lib/supabase/service-role";
import { createClient } from "@/lib/supabase/server";
import {
  acceptWorkspaceMemberInviteWithOAuthUser,
} from "@/lib/workspace/member-invites";
import { readNamesFromUserMetadata } from "@/lib/workspace/organization-member-profile";
import {
  touchLastSeenAndLogActivity,
  USER_ACTIVITY_ACTION,
} from "@/lib/user-activity";
import { resolvePlatformSignupAccess } from "@/lib/auth/platform-signup-access";
import { getTenantAccessBlockReason } from "@/lib/access-control";
import { trackSignupCompleteRegistration } from "@/lib/analytics/track-signup-meta";

function readAvatarFromMetadata(metadata: Record<string, unknown>): string {
  const value =
    (typeof metadata.avatar_url === "string" && metadata.avatar_url) ||
    (typeof metadata.picture === "string" && metadata.picture) ||
    (typeof metadata.photo_url === "string" && metadata.photo_url) ||
    "";
  return value.trim();
}

export async function GET(request: Request) {
  const requestUrl = new URL(request.url);
  const code = requestUrl.searchParams.get("code");
  const origin = (await getAuthRedirectOrigin()) ?? requestUrl.origin;

  if (!code) {
    const authError =
      requestUrl.searchParams.get("error_description") ??
      requestUrl.searchParams.get("error");
    const loginUrl = new URL("/login", origin);
    loginUrl.searchParams.set("error", authError ? "callback" : "missing_code");
    return NextResponse.redirect(loginUrl);
  }

  const supabase = await createClient();
  const { error } = await supabase.auth.exchangeCodeForSession(code);

  if (error) {
    console.error("[auth/callback] exchangeCodeForSession", error);
    const loginUrl = new URL("/login", origin);
    loginUrl.searchParams.set("error", "callback");
    return NextResponse.redirect(loginUrl);
  }

  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (user) {
    // Keep metadata normalized across password and OAuth identities.
    const metadata = (user.user_metadata ?? {}) as Record<string, unknown>;
    const names = readNamesFromUserMetadata({
      user_metadata: user.user_metadata,
      email: user.email,
    });
    const avatarUrl = readAvatarFromMetadata(metadata);
    const metadataPatch: Record<string, unknown> = {};

    if (
      (!metadata.first_name || typeof metadata.first_name !== "string") &&
      names.firstName
    ) {
      metadataPatch.first_name = names.firstName;
    }
    if (
      (!metadata.last_name || typeof metadata.last_name !== "string") &&
      names.lastName
    ) {
      metadataPatch.last_name = names.lastName;
    }
    if (avatarUrl && (!metadata.avatar_url || typeof metadata.avatar_url !== "string")) {
      metadataPatch.avatar_url = avatarUrl;
    }

    const termsVersionFromRegister = await readRegisterTermsOAuthCookie();
    if (termsVersionFromRegister) {
      const acceptance = termsAcceptanceMetadata();
      if (!metadata[TERMS_ACCEPTED_AT_METADATA]) {
        metadataPatch[TERMS_ACCEPTED_AT_METADATA] =
          acceptance[TERMS_ACCEPTED_AT_METADATA];
      }
      if (!metadata[TERMS_ACCEPTED_VERSION_METADATA]) {
        metadataPatch[TERMS_ACCEPTED_VERSION_METADATA] = termsVersionFromRegister;
      }
    }

    if (Object.keys(metadataPatch).length > 0) {
      const service = createServiceRoleClient();
      const { error: metadataError } = await service.auth.admin.updateUserById(user.id, {
        user_metadata: {
          ...metadata,
          ...metadataPatch,
        },
      });
      if (metadataError) {
        console.error("[auth/callback] normalize user_metadata", metadataError);
      } else if (termsVersionFromRegister) {
        await clearRegisterTermsOAuthCookie();
      }
    } else if (termsVersionFromRegister) {
      await clearRegisterTermsOAuthCookie();
    }

    // Safe fallback for ambiguous linking cases: never proceed with two distinct user IDs sharing email.
    if (user.email) {
      try {
        const service = createServiceRoleClient();
        const existing = await findAuthUserByEmail(service, user.email);
        if (existing && existing.id !== user.id) {
          await supabase.auth.signOut();
          const loginUrl = new URL("/login", origin);
          loginUrl.searchParams.set("error", "oauth_link_conflict");
          return NextResponse.redirect(loginUrl);
        }
      } catch (lookupError) {
        console.error("[auth/callback] email link lookup", lookupError);
      }
    }

    const service = createServiceRoleClient();
    const ownerInviteToken = await readOwnerInviteOAuthCookie();
    if (ownerInviteToken) {
      // Existing workspace members should not be affected by invite cookies.
      const { data: existingMembership } = await service
        .from("organization_members")
        .select("organization_id")
        .eq("user_id", user.id)
        .maybeSingle();

      if (existingMembership) {
        await clearOwnerInviteOAuthCookie();
      } else {
      const invite = await getPlatformOwnerInviteByToken(service, ownerInviteToken);
      const fallbackNames = invite
        ? splitOwnerRecipientName(invite.recipientName)
        : { firstName: "User", lastName: "Owner" };
      const names = readNamesFromUserMetadata({
        user_metadata: user.user_metadata,
        email: user.email,
      });

      const inviteResult = await acceptPlatformOwnerInviteWithOAuthUser(service, {
        token: ownerInviteToken,
        userId: user.id,
        email: user.email ?? "",
        firstName: names.firstName || fallbackNames.firstName,
        lastName: names.lastName || fallbackNames.lastName,
      });

      if (!inviteResult.ok) {
        // Clear token to avoid cookie conflicts with regular sign-ins.
        await clearOwnerInviteOAuthCookie();
        await supabase.auth.signOut();
        const welcomeUrl = new URL(`/welcome/${ownerInviteToken}`, origin);
        welcomeUrl.searchParams.set("error", inviteResult.error);
        return NextResponse.redirect(welcomeUrl);
      }

      await clearOwnerInviteOAuthCookie();

      await touchLastSeenAndLogActivity(supabase, user.id, {
        action: USER_ACTIVITY_ACTION.ORG_CREATE,
        organizationId: inviteResult.organizationId,
        metadata: { via: "platform_owner_invite_oauth" },
      });
      await supabase.auth.refreshSession();
      return NextResponse.redirect(new URL("/dashboard/operations", origin));
      }
    }

    const platformAdminInviteToken = await readPlatformAdminInviteOAuthCookie();
    if (platformAdminInviteToken) {
      const invite = await getPlatformAdminInviteByToken(service, platformAdminInviteToken);
      const fallbackNames = invite
        ? splitRecipientName(invite.recipientName)
        : { firstName: "User", lastName: "Admin" };
      const names = readNamesFromUserMetadata({
        user_metadata: user.user_metadata,
        email: user.email,
      });

      const inviteResult = await acceptPlatformAdminInviteWithOAuthUser(service, {
        token: platformAdminInviteToken,
        userId: user.id,
        email: user.email ?? "",
        firstName: names.firstName || fallbackNames.firstName,
        lastName: names.lastName || fallbackNames.lastName,
      });

      if (!inviteResult.ok) {
        await clearPlatformAdminInviteOAuthCookie();
        await supabase.auth.signOut();
        const inviteUrl = new URL(`/platform-invite/${platformAdminInviteToken}`, origin);
        inviteUrl.searchParams.set("error", inviteResult.error);
        return NextResponse.redirect(inviteUrl);
      }

      await clearPlatformAdminInviteOAuthCookie();

      await touchLastSeenAndLogActivity(supabase, user.id, {
        action: USER_ACTIVITY_ACTION.AUTH_SIGN_IN,
        metadata: { via: "platform_admin_invite_oauth" },
      });
      await supabase.auth.refreshSession();
      return NextResponse.redirect(new URL("/admin", origin));
    }

    const memberInviteToken = await readMemberInviteOAuthCookie();
    if (memberInviteToken) {
      const { data: existingMembership } = await service
        .from("organization_members")
        .select("organization_id")
        .eq("user_id", user.id)
        .maybeSingle();

      if (existingMembership) {
        await clearMemberInviteOAuthCookie();
      } else {
        const fallbackNames = { firstName: "User", lastName: "Member" };
        const names = readNamesFromUserMetadata({
          user_metadata: user.user_metadata,
          email: user.email,
        });

        const inviteResult = await acceptWorkspaceMemberInviteWithOAuthUser(service, {
          token: memberInviteToken,
          userId: user.id,
          firstName: names.firstName || fallbackNames.firstName,
          lastName: names.lastName || fallbackNames.lastName,
        });

        if (!inviteResult.ok) {
          await clearMemberInviteOAuthCookie();
          await supabase.auth.signOut();
          const joinUrl = new URL(`/join/${memberInviteToken}`, origin);
          joinUrl.searchParams.set("error", inviteResult.error);
          return NextResponse.redirect(joinUrl);
        }

        await clearMemberInviteOAuthCookie();

        await touchLastSeenAndLogActivity(supabase, user.id, {
          action: USER_ACTIVITY_ACTION.AUTH_SIGN_IN,
          organizationId: inviteResult.organizationId,
          metadata: { via: "workspace_invite_oauth" },
        });
        await supabase.auth.refreshSession();
        return NextResponse.redirect(new URL("/dashboard/operations", origin));
      }
    }

    const signupAccess = await resolvePlatformSignupAccess(service, user);
    if (!signupAccess.allowed) {
      if (signupAccess.isNewSelfServiceAccount) {
        const { error: deleteError } = await service.auth.admin.deleteUser(user.id);
        if (deleteError) {
          console.error("[auth/callback] delete blocked signup user", deleteError);
        }
      }
      await supabase.auth.signOut();
      const loginUrl = new URL("/login", origin);
      loginUrl.searchParams.set("error", "signup_disabled");
      return NextResponse.redirect(loginUrl);
    }

    const block = await getTenantAccessBlockReason(supabase, user.id);
    if (block) {
      await supabase.auth.signOut();
      const loginUrl = new URL("/login", origin);
      loginUrl.searchParams.set("error", block);
      return NextResponse.redirect(loginUrl);
    }

    if (signupAccess.isNewSelfServiceAccount && user.email) {
      await trackSignupCompleteRegistration({
        userId: user.id,
        email: user.email,
        eventSourceUrl: `${origin}/register`,
      });
    }

    await touchLastSeenAndLogActivity(supabase, user.id, {
      action: USER_ACTIVITY_ACTION.AUTH_SIGN_IN,
      metadata: { via: "oauth_callback" },
    });
    await supabase.auth.refreshSession();
    const destination = await resolvePostAuthRedirectPath(supabase, user.id);
    return NextResponse.redirect(new URL(destination, origin));
  }

  return NextResponse.redirect(new URL("/login", origin));
}
