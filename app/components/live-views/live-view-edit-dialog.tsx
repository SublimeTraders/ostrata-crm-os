"use client";

import { useState } from "react";

import {
  renameLiveViewAction,
  updateLiveViewDescriptionAction,
} from "@/app/[locale]/dashboard/views/actions";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { NATIVE_DIALOG_CLASS, useNativeDialog } from "@/components/ui/native-dialog";

type Props = {
  open: boolean;
  viewId: string;
  title: string;
  description: string;
  onClose: () => void;
  onSaved: (values: { title: string; description: string }) => void;
};

export function LiveViewEditDialog({
  open,
  viewId,
  title,
  description,
  onClose,
  onSaved,
}: Props) {
  const dialogRef = useNativeDialog(open);
  const [draftTitle, setDraftTitle] = useState(title);
  const [draftDescription, setDraftDescription] = useState(description);
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const dialogResetKey = open ? `${title}\0${description}` : null;
  const [prevDialogResetKey, setPrevDialogResetKey] = useState<string | null>(null);
  if (open && dialogResetKey !== prevDialogResetKey) {
    setPrevDialogResetKey(dialogResetKey);
    if (draftTitle !== title) setDraftTitle(title);
    if (draftDescription !== description) setDraftDescription(description);
    if (error !== null) setError(null);
  }
  if (!open && prevDialogResetKey !== null) {
    setPrevDialogResetKey(null);
  }

  async function handleSubmit(event: React.FormEvent) {
    event.preventDefault();
    setPending(true);
    setError(null);

    const titleResult = await renameLiveViewAction(viewId, draftTitle);
    if (!titleResult.ok) {
      setPending(false);
      setError(titleResult.error);
      return;
    }

    const descriptionResult = await updateLiveViewDescriptionAction(viewId, draftDescription);
    setPending(false);

    if (!descriptionResult.ok) {
      setError(descriptionResult.error);
      return;
    }

    onSaved({
      title: titleResult.title,
      description: descriptionResult.description,
    });
  }

  return (
    <dialog
      ref={dialogRef}
      className={NATIVE_DIALOG_CLASS}
      onClose={onClose}
      onCancel={(event) => {
        event.preventDefault();
        if (!pending) {
          onClose();
        }
      }}
    >
      {open ? (
        <form
          className="flex flex-col gap-[length:var(--space-6)] p-[length:var(--space-7)]"
          onSubmit={(event) => void handleSubmit(event)}
        >
          <header className="flex flex-col gap-[length:var(--space-2)]">
            <h2 className="text-[length:var(--text-lg)] font-semibold tracking-[var(--tracking-snug)] text-[var(--fg-1)]">
              Edit live view
            </h2>
            <p className="text-[length:var(--text-sm)] text-[var(--fg-3)]">
              Update the title and description shown on the list.
            </p>
          </header>

          <div className="flex flex-col gap-[length:var(--space-4)]">
            <div className="flex flex-col gap-[length:var(--space-2)]">
              <Label htmlFor={`live-view-edit-title-${viewId}`}>Title</Label>
              <Input
                id={`live-view-edit-title-${viewId}`}
                value={draftTitle}
                onChange={(event) => setDraftTitle(event.target.value)}
                maxLength={120}
                autoFocus
              />
            </div>
            <div className="flex flex-col gap-[length:var(--space-2)]">
              <Label htmlFor={`live-view-edit-description-${viewId}`}>Description</Label>
              <textarea
                id={`live-view-edit-description-${viewId}`}
                value={draftDescription}
                onChange={(event) => setDraftDescription(event.target.value)}
                maxLength={280}
                rows={3}
                className="min-h-[5.5rem] w-full resize-y rounded-[length:var(--radius-md)] border border-[var(--border-1)] bg-[var(--surface-2)] px-[length:var(--space-3)] py-[length:var(--space-2)] text-[length:var(--text-sm)] text-[var(--fg-1)] outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)]"
                placeholder="Short summary of what this view shows"
              />
            </div>
            {error ? (
              <p className="text-[length:var(--text-sm)] text-[var(--danger)]">{error}</p>
            ) : null}
          </div>

          <div className="flex flex-col-reverse gap-[length:var(--space-3)] sm:flex-row sm:justify-end">
            <Button type="button" variant="secondary" disabled={pending} onClick={onClose}>
              Cancel
            </Button>
            <Button type="submit" disabled={pending}>
              {pending ? "Saving…" : "Save"}
            </Button>
          </div>
        </form>
      ) : null}
    </dialog>
  );
}
