/** Coachmark phases within a catalog step (not separate checklist rows). */

import type { SetupGuideStepId } from "@/lib/setup-guide/steps";

export const SETUP_GUIDE_PHASES = {
  "workspace-branding": ["names", "save"],
  "google-drive": ["connect", "disconnect"],
  "telegram-workspace": ["enable", "disable"],
  registry: ["enable", "disable"],
  "create-object": ["open-create", "name-in-dialog", "save"],
  "create-field": ["open-form", "type", "fill", "save"],
  permissions: [
    "list",
    "name",
    "create",
    "expand",
    "col-view",
    "col-create",
    "col-update",
    "col-delete",
    "field-read",
    "field-edit",
    "save",
  ],
  "workspace-ai": ["write", "save"],
  "personal-ai": ["role", "address", "tone", "save"],
  "google-calendar": ["connect", "disconnect"],
  "telegram-personal": ["connect", "disconnect"],
  mcp: ["name", "create", "reference"],
} as const satisfies Record<SetupGuideStepId, readonly string[]>;

export type SetupGuidePhaseFor<S extends SetupGuideStepId> =
  (typeof SETUP_GUIDE_PHASES)[S][number];

export type SetupGuidePhaseId = (typeof SETUP_GUIDE_PHASES)[SetupGuideStepId][number];

/** `data-setup-guide` value for a step phase. */
export function phaseAnchor(stepId: SetupGuideStepId, phase: string): string {
  return `${stepId}--${phase}`;
}

export function defaultPhase(stepId: SetupGuideStepId): string {
  return SETUP_GUIDE_PHASES[stepId][0]!;
}

export function isValidPhase(stepId: SetupGuideStepId, phase: string): boolean {
  return (SETUP_GUIDE_PHASES[stepId] as readonly string[]).includes(phase);
}

export function nextPhase(stepId: SetupGuideStepId, phase: string): string | null {
  const phases = SETUP_GUIDE_PHASES[stepId] as readonly string[];
  const idx = phases.indexOf(phase);
  if (idx < 0 || idx >= phases.length - 1) return null;
  return phases[idx + 1]!;
}

export function previousPhase(stepId: SetupGuideStepId, phase: string): string | null {
  const phases = SETUP_GUIDE_PHASES[stepId] as readonly string[];
  const idx = phases.indexOf(phase);
  if (idx <= 0) return null;
  return phases[idx - 1]!;
}

/**
 * Infer phase from dashboard path. Returns null when path does not constrain
 * the phase (keep current client phase).
 */
export function inferPhaseFromPath(
  stepId: SetupGuideStepId,
  logicalPath: string,
): string | null {
  switch (stepId) {
    case "permissions": {
      if (logicalPath === "/dashboard/permissions") return "list";
      if (logicalPath === "/dashboard/permissions/new") return "name";
      // Profile editor: keep client phase (expand → columns → save).
      if (/^\/dashboard\/permissions\/[^/]+$/.test(logicalPath)) return null;
      return null;
    }
    case "create-object": {
      if (logicalPath === "/dashboard/objects") return "open-create";
      return null;
    }
    // Object detail after create-object handoff: form auto-opens — start on type.
    case "create-field":
      if (logicalPath.startsWith("/dashboard/objects/")) return "type";
      return null;
    // Integrations: path cannot tell connect vs disconnect (or enable vs
    // disable). Returning an entry phase here fought live-fact sync and
    // caused Maximum update depth (connect ⇄ disconnect).
    case "google-drive":
    case "telegram-workspace":
    case "registry":
    case "workspace-branding":
    case "workspace-ai":
    case "personal-ai":
    case "google-calendar":
    case "telegram-personal":
    case "mcp":
      return null;
    default:
      return null;
  }
}

/** Prefer path-inferred phase when it differs from list↔editor transitions. */
export function syncPhaseWithPath(input: {
  stepId: SetupGuideStepId;
  logicalPath: string;
  currentPhase: string;
}): string {
  const inferred = inferPhaseFromPath(input.stepId, input.logicalPath);
  if (!inferred) {
    // Profile editor: name/create tips belong on /new — jump into the matrix walkthrough.
    if (
      input.stepId === "permissions" &&
      /^\/dashboard\/permissions\/[^/]+$/.test(input.logicalPath) &&
      input.logicalPath !== "/dashboard/permissions/new"
    ) {
      if (
        input.currentPhase === "list" ||
        input.currentPhase === "name" ||
        input.currentPhase === "create" ||
        !isValidPhase(input.stepId, input.currentPhase)
      ) {
        return "expand";
      }
      return input.currentPhase;
    }
    return isValidPhase(input.stepId, input.currentPhase)
      ? input.currentPhase
      : defaultPhase(input.stepId);
  }

  // Objects list path does not distinguish dialog phases — keep client advances.
  if (
    input.stepId === "create-object" &&
    inferred === "open-create" &&
    (input.currentPhase === "name-in-dialog" || input.currentPhase === "save")
  ) {
    return input.currentPhase;
  }

  // Object detail: keep later tips after the user advances past type.
  if (
    input.stepId === "create-field" &&
    inferred === "type" &&
    (input.currentPhase === "fill" || input.currentPhase === "save")
  ) {
    return input.currentPhase;
  }

  // Create-profile page hosts name → create (submit) only.
  if (
    input.stepId === "permissions" &&
    input.logicalPath === "/dashboard/permissions/new"
  ) {
    if (input.currentPhase === "create") return "create";
    return "name";
  }

  // Belt-and-suspenders: never force entry phase over post-connect tips.
  if (
    (input.stepId === "google-drive" &&
      inferred === "connect" &&
      input.currentPhase === "disconnect") ||
    (input.stepId === "telegram-workspace" &&
      inferred === "enable" &&
      input.currentPhase === "disable") ||
    (input.stepId === "registry" &&
      inferred === "enable" &&
      input.currentPhase === "disable")
  ) {
    return input.currentPhase;
  }

  return inferred;
}

/**
 * Tip→tip Next is blocked (in-tip error) only when the next tip’s target does
 * not exist until the user clicks — e.g. open a dialog, create credentials,
 * or navigate to the create-profile page.
 *
 * Everything else is skippable with Next / Next step (integrations, Save,
 * educational matrix tips, optional AI copy, etc.).
 */
const ACTION_GATED_PHASES: {
  readonly [K in SetupGuideStepId]?: readonly SetupGuidePhaseFor<K>[];
} = {
  // Dialog must be open before name/save tips.
  "create-object": ["open-create"],
  // Form must be open before fill/save tips.
  "create-field": ["open-form"],
  // list → /new; create → profile editor (matrix tips).
  permissions: ["list", "create"],
  // Credentials reveal only after Create connection.
  mcp: ["create"],
};

export function isActionGatedPhase(
  stepId: SetupGuideStepId,
  phase: string,
): boolean {
  const gated = ACTION_GATED_PHASES[stepId];
  if (!gated) return false;
  return (gated as readonly string[]).includes(phase);
}
