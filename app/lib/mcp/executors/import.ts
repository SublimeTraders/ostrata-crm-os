import {
  handleCreateImportJob,
  handleGetImportJob,
  handleListImportJobs,
  handleRunImportJob,
  handleValidateImportJob,
} from "@/lib/api/v1/handlers/import-jobs";
import { getMcpAuth } from "@/lib/mcp/context";
import { mcpErrorResult, mcpTextResult, parseHandlerJson, toApiHandlerContext } from "@/lib/mcp/helpers";

async function runHandler(responsePromise: Promise<Response>) {
  const response = await responsePromise;
  const parsed = await parseHandlerJson<unknown>(response);
  if (!parsed.ok) {
    return mcpErrorResult(parsed.message);
  }
  return mcpTextResult(parsed.data);
}

export async function mcpListImportJobs() {
  return runHandler(handleListImportJobs(toApiHandlerContext(getMcpAuth())));
}

export async function mcpCreateImportJob(body: Record<string, unknown>) {
  return runHandler(
    handleCreateImportJob(toApiHandlerContext(getMcpAuth(), { method: "POST", body })),
  );
}

export async function mcpGetImportJob(jobId: string) {
  return runHandler(handleGetImportJob(toApiHandlerContext(getMcpAuth()), jobId));
}

export async function mcpValidateImportJob(jobId: string) {
  return runHandler(
    handleValidateImportJob(toApiHandlerContext(getMcpAuth(), { method: "POST" }), jobId),
  );
}

export async function mcpRunImportJob(jobId: string) {
  return runHandler(
    handleRunImportJob(toApiHandlerContext(getMcpAuth(), { method: "POST" }), jobId),
  );
}
