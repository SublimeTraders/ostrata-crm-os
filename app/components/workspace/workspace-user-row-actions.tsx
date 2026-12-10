"use client";

import { useRouter } from "next/navigation";
import type { ComponentProps } from "react";
import * as React from "react";

import { deleteMemberInviteAction } from "@/app/[locale]/dashboard/(configure)/members/actions";
import {
  ROW_ACTIONS_MENU_DANGER_ITEM_CLASS,
  ROW_ACTIONS_MENU_ITEM_CLASS,
  RowActionsMenu,
} from "@/components/workspace/row-actions-menu";
import { Link } from "@/i18n/navigation";

type WorkspaceUserRowActionsProps = {
  href: ComponentProps<typeof Link>["href"];
  displayName: string;
  inviteId?: string;
  inviteStatus?: "pending" | "expired";
};

export function WorkspaceUserRowActions({
  href,
  displayName,
  inviteId,
  inviteStatus,
}: WorkspaceUserRowActionsProps) {
  const router = useRouter();
  const [deleting, startDeleteTransition] = React.useTransition();
  const canDeleteInvite = inviteStatus === "pending" && inviteId != null;
  const menuHeight = canDeleteInvite ? 88 : 48;

  return (
    <RowActionsMenu ariaLabel={`Actions for ${displayName}`} menuHeight={menuHeight}>
      {(closeMenu) => (
        <>
          <Link
            role="menuitem"
            href={href}
            className={ROW_ACTIONS_MENU_ITEM_CLASS}
            onClick={closeMenu}
          >
            Edit
          </Link>
          {canDeleteInvite ? (
            <button
              type="button"
              role="menuitem"
              disabled={deleting}
              className={`${ROW_ACTIONS_MENU_DANGER_ITEM_CLASS} disabled:opacity-50`}
              onClick={() => {
                closeMenu();
                startDeleteTransition(async () => {
                  const result = await deleteMemberInviteAction(inviteId);
                  if (result.ok) {
                    router.refresh();
                  }
                });
              }}
            >
              Delete invite
            </button>
          ) : null}
        </>
      )}
    </RowActionsMenu>
  );
}

export const WorkspaceMemberRowActions = WorkspaceUserRowActions;
