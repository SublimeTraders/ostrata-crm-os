export const PILOT_THREAD_NEAR_BOTTOM_THRESHOLD_PX = 96;
export const PILOT_RECORD_SCROLL_OFFSET_PX = 12;

function scrollRootToElement(
  scrollRoot: HTMLElement,
  element: HTMLElement,
  behavior: ScrollBehavior,
): void {
  const panelRect = element.getBoundingClientRect();
  const rootRect = scrollRoot.getBoundingClientRect();
  const top =
    panelRect.top - rootRect.top + scrollRoot.scrollTop - PILOT_RECORD_SCROLL_OFFSET_PX;
  scrollRoot.scrollTo({ top: Math.max(0, top), behavior });
}

export function panelScrollMode(input: {
  inStandardViewBody: boolean;
  isLeftDockedNotesPanel: boolean;
  inPilotWorkspace: boolean;
}): "standard-top" | "standard-align" | "workspace-align" | "into-view" {
  if (input.inStandardViewBody) {
    return input.isLeftDockedNotesPanel ? "standard-top" : "standard-align";
  }
  if (input.inPilotWorkspace) return "workspace-align";
  return "into-view";
}

export function scrollPilotWorkspaceToElement(
  element: HTMLElement,
  behavior: ScrollBehavior = "smooth",
): void {
  const standardBody = element.closest(".sv-record-panel-body");
  const scrollRoot = element.closest(".pilot-workspace-body");
  const mode = panelScrollMode({
    inStandardViewBody: standardBody instanceof HTMLElement,
    isLeftDockedNotesPanel: element.classList.contains("sv-record-notes-panel"),
    inPilotWorkspace: scrollRoot instanceof HTMLElement,
  });

  if (mode === "standard-top" && standardBody instanceof HTMLElement) {
    standardBody.scrollTo({ top: 0, behavior: "auto" });
    return;
  }
  if (mode === "standard-align" && standardBody instanceof HTMLElement) {
    scrollRootToElement(standardBody, element, behavior);
    return;
  }
  if (mode === "workspace-align" && scrollRoot instanceof HTMLElement) {
    scrollRootToElement(scrollRoot, element, behavior);
    return;
  }
  element.scrollIntoView({ behavior, block: "start", inline: "nearest" });
}

export function queryPilotRecordElement(
  root: ParentNode,
  recordId: string,
  schemaId?: string,
): HTMLElement | null {
  const el = root.querySelector(pilotRecordHostSelector(recordId, schemaId));
  return el instanceof HTMLElement ? el : null;
}

export function pilotRecordHostSelector(recordId: string, schemaId?: string): string {
  const recordPart = `[data-pilot-record-id="${recordId}"]`;
  return schemaId
    ? `${recordPart}[data-pilot-schema-id="${schemaId}"]`
    : recordPart;
}

export function isPilotThreadNearBottom(
  container: HTMLElement,
  threshold = PILOT_THREAD_NEAR_BOTTOM_THRESHOLD_PX,
): boolean {
  const distance =
    container.scrollHeight - container.scrollTop - container.clientHeight;
  return distance <= threshold;
}

export function shouldAutoScrollPilotThread(input: {
  threadChanged: boolean;
  isInitial: boolean;
  countGrew: boolean;
  tailChanged: boolean;
  userNearBottom: boolean;
}): boolean {
  if (input.threadChanged || input.isInitial) {
    return true;
  }

  if (!input.countGrew && !input.tailChanged) {
    return false;
  }

  return input.userNearBottom;
}
