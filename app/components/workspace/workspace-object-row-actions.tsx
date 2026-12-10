"use client";

import { Link } from "@/i18n/navigation";
import { useTranslations } from "next-intl";
import * as React from "react";

import {
  DeleteCustomObjectDialog,
  type DeleteCustomObjectDialogTarget,
} from "@/components/workspace/delete-custom-object-dialog";
import {
  ROW_ACTIONS_MENU_DANGER_ITEM_CLASS,
  ROW_ACTIONS_MENU_ITEM_CLASS,
  RowActionsMenu,
} from "@/components/workspace/row-actions-menu";

type WorkspaceObjectRowActionsProps = {
  schemaId: string;
  name: string;
  deletable: boolean;
  recordCount: number;
};

export function WorkspaceObjectRowActions({
  schemaId,
  name,
  deletable,
  recordCount,
}: WorkspaceObjectRowActionsProps) {
  const tCommon = useTranslations("common");
  const [deleteTarget, setDeleteTarget] = React.useState<DeleteCustomObjectDialogTarget | null>(
    null,
  );

  return (
    <>
      <RowActionsMenu ariaLabel={tCommon("actionsFor", { name })}>
        {(closeMenu) => (
          <>
            <Link
              role="menuitem"
              href={{ pathname: "/dashboard/objects/[id]", params: { id: schemaId } }}
              className={ROW_ACTIONS_MENU_ITEM_CLASS}
              onClick={closeMenu}
            >
              {tCommon("edit")}
            </Link>
            {deletable ? (
              <button
                type="button"
                role="menuitem"
                className={ROW_ACTIONS_MENU_DANGER_ITEM_CLASS}
                onClick={() => {
                  closeMenu();
                  setDeleteTarget({ id: schemaId, name, recordCount });
                }}
              >
                {tCommon("delete")}
              </button>
            ) : null}
          </>
        )}
      </RowActionsMenu>

      <DeleteCustomObjectDialog
        target={deleteTarget}
        onClose={() => setDeleteTarget(null)}
      />
    </>
  );
}
