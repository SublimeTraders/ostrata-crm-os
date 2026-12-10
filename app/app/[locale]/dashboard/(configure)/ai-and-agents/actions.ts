/**
 * OSS stub: AI and agents configuration actions - partial implementation
 * @proprietary (AI field batch jobs)
 */
"use server";

export async function revertWorkspaceAiInstructionsAction() {
  return { ok: false, error: "AI configuration not fully available in OSS mirror" };
}

export async function saveWorkspaceAiInstructionsAction() {
  return { ok: false, error: "AI configuration not fully available in OSS mirror" };
}

export async function saveWorkspaceAiQualityPresetAction() {
  return { ok: false, error: "AI configuration not fully available in OSS mirror" };
}

export async function cancelAiFieldBatchJobAction(_jobId: string) {
  return { ok: false, error: "AI field batch jobs not available in OSS mirror" };
}

export async function createAiFieldBatchScopeAction(_params: unknown) {
  return { ok: false, error: "AI field batch jobs not available in OSS mirror", jobId: "", totalCount: 0 };
}

export async function previewAiFieldBatchScopeAction(_params: unknown) {
  return { ok: false, error: "AI field batch jobs not available in OSS mirror", count: 0, truncated: false };
}

export async function getAiFieldBatchJobStatusAction(_jobId: string) {
  return { ok: false, error: "AI field batch jobs not available in OSS mirror" };
}

export async function getAiFieldBatchPageLocaleAction() {
  return "en";
}
