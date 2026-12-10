/** @deprecated Import from the scoped `*-actions.ts` modules instead. */
export {
  createOrganizationWithOwner,
  deleteOrganization,
  toggleOrgActive,
  updateOrganizationDailyTokenBudget,
  type CreateOrganizationWithOwnerResult,
  type DeleteOrganizationResult,
} from "@/app/[locale]/admin/organization-actions";

export {
  deletePlatformOwnerInviteAction,
  resendPlatformOwnerInviteAction,
  revokePlatformOwnerInviteAction,
  sendPlatformOwnerInviteAction,
  type DeletePlatformOwnerInviteResult,
  type ResendPlatformOwnerInviteResult,
  type RevokePlatformOwnerInviteResult,
  type SendPlatformOwnerInviteResult,
} from "@/app/[locale]/admin/invite-actions";

export {
  deletePlatformUser,
  setPlatformSignupEnabled,
  setUserAccountStatus,
  type DeletePlatformUserResult,
} from "@/app/[locale]/admin/account-actions";
