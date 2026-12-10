"use client";

import { Link } from "@/i18n/navigation";
import { useTranslations } from "next-intl";
import * as React from "react";

import {
  DeleteSchemaFieldDialog,
  type DeleteSchemaFieldDialogTarget,
} from "@/components/workspace/delete-schema-field-dialog";
import {
  ROW_ACTIONS_MENU_DANGER_ITEM_CLASS,
  ROW_ACTIONS_MENU_ITEM_CLASS,
  RowActionsMenu,
} from "@/components/workspace/row-actions-menu";

type ObjectFieldRowActionsProps = {
  schemaId: string;
  objectName: string;
  fieldApiName: string;
  fieldName: string;
  deletable: boolean;
};

export function ObjectFieldRowActions({
  schemaId,
  objectName,
  fieldApiName,
  fieldName,
  deletable,
}: ObjectFieldRowActionsProps) {
  const tCommon = useTranslations("common");
  const [deleteTarget, setDeleteTarget] = React.useState<DeleteSchemaFieldDialogTarget | null>(
    null,
  );

  return (
    <>
      <RowActionsMenu ariaLabel={tCommon("actionsFor", { name: fieldName })}>
        {(closeMenu) => (
          <>
            <Link
              role="menuitem"
              href={{
                pathname: "/dashboard/fields/[objectId]/[fieldApiName]",
                params: { objectId: schemaId, fieldApiName },
              }}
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
                  setDeleteTarget({ schemaId, fieldApiName, fieldName, objectName });
                }}
              >
                {tCommon("delete")}
              </button>
            ) : null}
          </>
        )}
      </RowActionsMenu>

      <DeleteSchemaFieldDialog target={deleteTarget} onClose={() => setDeleteTarget(null)} />
    </>
  );
}
