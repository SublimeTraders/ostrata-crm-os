import type { User } from "@supabase/supabase-js";

import type { createServiceRoleClient } from "@/lib/supabase/service-role";

import { resolveMemberAvatarUrl } from "@/lib/workspace/member-avatar";
import { allocateUniqueUsername } from "@/lib/workspace/workspace-users";

type ServiceClient = ReturnType<typeof createServiceRoleClient>;

export type MemberNameFields = {
  first_name: string;
  last_name: string;
  username: string;
};

function trimName(value: string | null | undefined): string {
  return typeof value === "string" ? value.trim() : "";
}

export type PersonalProfileFields = {
  email: string;
  firstName: string;
  lastName: string;
  phone: string;
  avatarUrl: string;
};

/** Merges organization_members row with signup names stored on auth.users metadata. */
export function resolvePersonalProfileFields(input: {
  email?: string | null;
  userMetadata?: User["user_metadata"];
  membership?: {
    first_name?: string | null;
    last_name?: string | null;
    phone?: string | null;
    avatar_path?: string | null;
  } | null;
}): PersonalProfileFields {
  const metadataNames = readNamesFromUserMetadata({
    user_metadata: input.userMetadata,
    email: input.email,
  });

  const memberFirst = trimName(input.membership?.first_name);
  const memberLast = trimName(input.membership?.last_name);

  return {
    email: trimName(input.email),
    firstName: memberFirst || metadataNames.firstName,
    lastName: memberLast || metadataNames.lastName,
    phone: trimName(input.membership?.phone),
    avatarUrl:
      resolveMemberAvatarUrl({
        avatarPath: input.membership?.avatar_path,
        userMetadata: input.userMetadata,
      }) ?? "",
  };
}

export function memberHasOAuthPicture(userMetadata?: User["user_metadata"]): boolean {
  return Boolean(readAvatarFromUserMetadata(userMetadata));
}

export function readAvatarFromUserMetadata(userMetadata?: User["user_metadata"]): string {
  const metadata = userMetadata ?? {};
  const avatar =
    (typeof metadata.avatar_url === "string" && metadata.avatar_url) ||
    (typeof metadata.picture === "string" && metadata.picture) ||
    (typeof metadata.photo_url === "string" && metadata.photo_url) ||
    "";
  return avatar.trim();
}

/** Reads signup / OAuth names from Supabase auth user metadata. */
export function readNamesFromUserMetadata(user: {
  user_metadata?: User["user_metadata"];
  email?: string | null;
}): { firstName: string; lastName: string } {
  const metadata = user.user_metadata ?? {};
  let firstName =
    typeof metadata.first_name === "string" ? metadata.first_name.trim() : "";
  let lastName =
    typeof metadata.last_name === "string" ? metadata.last_name.trim() : "";
  const givenName =
    typeof metadata.given_name === "string" ? metadata.given_name.trim() : "";
  const familyName =
    typeof metadata.family_name === "string" ? metadata.family_name.trim() : "";

  if (!firstName && givenName) {
    firstName = givenName;
  }
  if (!lastName && familyName) {
    lastName = familyName;
  }

  if (firstName && lastName) {
    return { firstName, lastName };
  }

  const fullNameRaw =
    (typeof metadata.full_name === "string" && metadata.full_name) ||
    (typeof metadata.name === "string" && metadata.name) ||
    "";
  const fullName = fullNameRaw.trim();
  if (fullName) {
    const parts = fullName.split(/\s+/).filter(Boolean);
    if (parts.length >= 2) {
      return {
        firstName: firstName || parts[0]!,
        lastName: lastName || parts.slice(1).join(" "),
      };
    }
    if (parts.length === 1 && !firstName) {
      return { firstName: parts[0]!, lastName: lastName || "Member" };
    }
  }

  const localPart = user.email?.split("@")[0]?.replace(/[._+-]+/g, " ").trim();
  if (localPart) {
    const parts = localPart.split(/\s+/).filter(Boolean);
    return {
      firstName: firstName || parts[0] || "User",
      lastName: lastName || parts.slice(1).join(" ") || "Member",
    };
  }

  return {
    firstName: firstName || "User",
    lastName: lastName || "Member",
  };
}

/** Builds organization_members name columns + unique username for a new member row. */
export async function prepareOrganizationMemberFields(
  service: ServiceClient,
  input: {
    user: Pick<User, "id" | "user_metadata" | "email">;
    organizationName: string;
    excludeUserId?: string;
  },
): Promise<MemberNameFields | null> {
  const { firstName, lastName } = readNamesFromUserMetadata(input.user);
  const username = await allocateUniqueUsername(
    service,
    firstName,
    lastName,
    input.organizationName,
    input.excludeUserId ?? input.user.id,
  );
  if (!username) {
    return null;
  }

  return {
    first_name: firstName,
    last_name: lastName,
    username,
  };
}

/**
 * Backfills missing member names from auth metadata (signup stored names only on auth.users).
 */
export async function backfillOrganizationMemberNamesIfMissing(
  service: ServiceClient,
  input: {
    user: Pick<User, "id" | "user_metadata" | "email">;
    organizationId: string;
    organizationName: string;
  },
): Promise<void> {
  const { data: member, error } = await service
    .from("organization_members")
    .select("first_name, last_name, username")
    .eq("organization_id", input.organizationId)
    .eq("user_id", input.user.id)
    .maybeSingle();

  if (error || !member) {
    if (error) {
      console.error("[organization-member-profile] backfill lookup", error);
    }
    return;
  }

  const hasFirst =
    typeof member.first_name === "string" && member.first_name.trim().length > 0;
  const hasLast =
    typeof member.last_name === "string" && member.last_name.trim().length > 0;
  if (hasFirst && hasLast) {
    return;
  }

  const fields = await prepareOrganizationMemberFields(service, {
    user: input.user,
    organizationName: input.organizationName,
    excludeUserId: input.user.id,
  });
  if (!fields) {
    return;
  }

  const { error: updateError } = await service
    .from("organization_members")
    .update({
      first_name: fields.first_name,
      last_name: fields.last_name,
      username: member.username?.trim() ? member.username : fields.username,
    })
    .eq("organization_id", input.organizationId)
    .eq("user_id", input.user.id);

  if (updateError) {
    console.error("[organization-member-profile] backfill update", updateError);
  }
}
