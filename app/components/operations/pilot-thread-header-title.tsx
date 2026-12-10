"use client";

import { Pencil } from "lucide-react";
import { useState } from "react";

import { ThreadRenameField } from "@/components/operations/thread-rename-field";
import { cn } from "@/lib/utils";

type Props = {
  title: string;
  onRename: (title: string) => void;
  readOnly?: boolean;
};

export function PilotThreadHeaderTitle({ title, onRename, readOnly = false }: Props) {
  const [isRenaming, setIsRenaming] = useState(false);

  if (isRenaming) {
    return (
      <div className="pilot-workspace-title-row">
        <ThreadRenameField
          value={title}
          inputClassName="pilot-workspace-title-input"
          onCommit={(next) => {
            onRename(next);
            setIsRenaming(false);
          }}
          onCancel={() => setIsRenaming(false)}
        />
      </div>
    );
  }

  return (
    <div className="pilot-workspace-title-row">
      <h1
        className={cn("pilot-workspace-title")}
        title={readOnly ? undefined : "Double-click to rename"}
        onDoubleClick={readOnly ? undefined : () => setIsRenaming(true)}
      >
        {title}
      </h1>
      {readOnly ? null : (
        <button
          type="button"
          className="pilot-workspace-title-edit"
          aria-label="Rename thread"
          title="Rename thread"
          onClick={() => setIsRenaming(true)}
        >
          <Pencil className="size-3.5" strokeWidth={1.75} />
        </button>
      )}
    </div>
  );
}
