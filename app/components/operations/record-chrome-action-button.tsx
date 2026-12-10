"use client";

import { Paperclip, StickyNote, type LucideIcon } from "lucide-react";

import { cn } from "@/lib/utils";

type Props = {
  icon: LucideIcon;
  label: string;
  ariaLabel?: string;
  pressed?: boolean;
  disabled?: boolean;
  onClick: () => void;
};

export function RecordChromeActionButton({
  icon: Icon,
  label,
  ariaLabel,
  pressed = false,
  disabled = false,
  onClick,
}: Props) {
  return (
    <button
      type="button"
      className={cn(
        "record-chrome-action",
        pressed && "record-chrome-action--pressed",
      )}
      aria-label={ariaLabel ?? label}
      aria-pressed={pressed}
      disabled={disabled}
      onClick={(event) => {
        event.stopPropagation();
        onClick();
      }}
    >
      <Icon className="record-chrome-action-icon" strokeWidth={1.75} aria-hidden />
      <span className="record-chrome-action-label">{label}</span>
    </button>
  );
}

type PairProps = {
  notesLabel: string;
  attachmentsLabel: string;
  notesPressed?: boolean;
  attachmentsPressed?: boolean;
  showAttachments?: boolean;
  onNotes: () => void;
  onAttachments?: () => void;
};

export function RecordChromeNotesAttachmentsPair({
  notesLabel,
  attachmentsLabel,
  notesPressed = false,
  attachmentsPressed = false,
  showAttachments = true,
  onNotes,
  onAttachments,
}: PairProps) {
  return (
    <div className="record-chrome-action-pair">
      <RecordChromeActionButton
        icon={StickyNote}
        label={notesLabel}
        pressed={notesPressed}
        onClick={onNotes}
      />
      {showAttachments && onAttachments ? (
        <RecordChromeActionButton
          icon={Paperclip}
          label={attachmentsLabel}
          pressed={attachmentsPressed}
          onClick={onAttachments}
        />
      ) : null}
    </div>
  );
}
