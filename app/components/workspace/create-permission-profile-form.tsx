"use client";

import { useRouter } from "next/navigation";
import * as React from "react";

import { createPermissionProfileAction } from "@/app/[locale]/dashboard/(configure)/permissions/actions";
import { useSetupGuide } from "@/components/setup-guide/setup-guide-provider";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

const ERROR_MESSAGES: Record<string, string> = {
  invalid_name: "Name is required.",
  invalid_api_name: "Could not derive a valid API name from the name.",
  api_name_taken: "That API name is already in use.",
  insert_failed: "Could not create profile. Try again.",
};

const TYPING_ADVANCE_MS = 1000;

export function CreatePermissionProfileForm() {
  const router = useRouter();
  const { tourActive, activeStep, tourPhase, setTourPhase } = useSetupGuide();
  const guidePermissions = tourActive && activeStep?.id === "permissions";
  const [name, setName] = React.useState("");
  const [description, setDescription] = React.useState("");
  const [error, setError] = React.useState<string | null>(null);
  const [pending, startTransition] = React.useTransition();
  const typingAdvanceTimerRef = React.useRef<number | null>(null);
  const tourPhaseRef = React.useRef(tourPhase);
  tourPhaseRef.current = tourPhase;

  React.useEffect(() => {
    return () => {
      if (typingAdvanceTimerRef.current != null) {
        window.clearTimeout(typingAdvanceTimerRef.current);
      }
    };
  }, []);

  function scheduleAdvanceAfterTyping() {
    if (!guidePermissions) return;
    if (typingAdvanceTimerRef.current != null) {
      window.clearTimeout(typingAdvanceTimerRef.current);
    }
    typingAdvanceTimerRef.current = window.setTimeout(() => {
      typingAdvanceTimerRef.current = null;
      // Only nudge forward from the name tip — don't yank later tips back.
      if (tourPhaseRef.current === "name" || tourPhaseRef.current == null) {
        setTourPhase("create");
      }
    }, TYPING_ADVANCE_MS);
  }

  return (
    <form
      className="flex max-w-xl flex-col gap-[length:var(--space-6)]"
      onSubmit={(event) => {
        event.preventDefault();
        setError(null);
        if (typingAdvanceTimerRef.current != null) {
          window.clearTimeout(typingAdvanceTimerRef.current);
          typingAdvanceTimerRef.current = null;
        }
        startTransition(async () => {
          const result = await createPermissionProfileAction({
            name,
            description: description || undefined,
          });
          if (!result.ok) {
            setError(ERROR_MESSAGES[result.error] ?? "Could not create profile.");
            return;
          }
          if (guidePermissions) {
            // Next tips live on the editor: unfold object → columns → save.
            setTourPhase("expand");
            router.push(
              `/dashboard/permissions/${result.profileId}?guide=permissions`,
            );
            return;
          }
          router.push(`/dashboard/permissions/${result.profileId}`);
          router.refresh();
        });
      }}
    >
      {error ? (
        <div
          role="alert"
          className="rounded-[length:var(--radius-sm)] border border-[color-mix(in_oklch,var(--danger)_45%,var(--border-1))] px-3 py-3 text-sm text-[var(--danger)]"
        >
          {error}
        </div>
      ) : null}
      <div data-setup-guide={guidePermissions ? "permissions--name" : undefined}>
        <Label htmlFor="profile-name">Display name</Label>
        <Input
          id="profile-name"
          value={name}
          onChange={(e) => {
            const value = e.target.value;
            setName(value);
            if (guidePermissions && value.trim()) {
              scheduleAdvanceAfterTyping();
            } else if (typingAdvanceTimerRef.current != null) {
              window.clearTimeout(typingAdvanceTimerRef.current);
              typingAdvanceTimerRef.current = null;
            }
          }}
          required
          className="mt-2 h-10"
          placeholder="Sales rep"
        />
      </div>
      <div>
        <Label htmlFor="profile-description">Description (optional)</Label>
        <textarea
          id="profile-description"
          value={description}
          onChange={(e) => setDescription(e.target.value)}
          className="mt-2 min-h-[80px] w-full rounded-sm border border-[var(--border-1)] bg-[var(--surface-2)] px-3 py-2 text-sm text-[var(--fg-1)]"
          placeholder="Can view contacts and edit deals except amount."
        />
      </div>
      <Button
        type="submit"
        disabled={pending}
        data-setup-guide={guidePermissions ? "permissions--create" : undefined}
      >
        {pending ? "Creating…" : "Create profile"}
      </Button>
    </form>
  );
}
