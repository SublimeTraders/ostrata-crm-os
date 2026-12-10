import {
  handleCreateObject,
  handleDeleteObject,
  handleGetObject,
  handleListObjects,
  handleUpdateObject,
} from "@/lib/api/v1/handlers/objects";
import {
  handleCreateField,
  handleDeleteField,
  handleGetField,
  handleListFields,
  handleUpdateField,
} from "@/lib/api/v1/handlers/fields";
import { normalizeIncomingFieldBody } from "@/lib/api/schemas/normalize-field-body";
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

export async function mcpListObjectsViaApi() {
  return runHandler(handleListObjects(toApiHandlerContext(getMcpAuth())));
}

export async function mcpCreateObject(body: {
  name: string;
  apiName: string;
  attachmentsEnabled?: boolean;
}) {
  return runHandler(
    handleCreateObject(toApiHandlerContext(getMcpAuth(), { method: "POST", body })),
  );
}

export async function mcpUpdateObject(
  objectApiName: string,
  body: { name?: string; apiName?: string; attachmentsEnabled?: boolean },
) {
  return runHandler(
    handleUpdateObject(
      toApiHandlerContext(getMcpAuth(), { method: "PATCH", body }),
      objectApiName,
    ),
  );
}

export async function mcpDeleteObject(objectApiName: string) {
  return runHandler(handleDeleteObject(toApiHandlerContext(getMcpAuth()), objectApiName));
}

export async function mcpAddField(
  objectApiName: string,
  body: Record<string, unknown>,
) {
  return runHandler(
    handleCreateField(
      toApiHandlerContext(getMcpAuth(), {
        method: "POST",
        body: normalizeIncomingFieldBody(body),
      }),
      objectApiName,
    ),
  );
}

export async function mcpUpdateField(
  objectApiName: string,
  fieldApiName: string,
  body: Record<string, unknown>,
) {
  return runHandler(
    handleUpdateField(
      toApiHandlerContext(getMcpAuth(), {
        method: "PATCH",
        body: normalizeIncomingFieldBody(body),
      }),
      objectApiName,
      fieldApiName,
    ),
  );
}

export async function mcpRemoveField(objectApiName: string, fieldApiName: string) {
  return runHandler(
    handleDeleteField(toApiHandlerContext(getMcpAuth()), objectApiName, fieldApiName),
  );
}

export async function mcpDescribeObjectViaApi(objectApiName: string) {
  return runHandler(handleGetObject(toApiHandlerContext(getMcpAuth()), objectApiName));
}

export async function mcpListFields(objectApiName: string) {
  return runHandler(handleListFields(toApiHandlerContext(getMcpAuth()), objectApiName));
}

export async function mcpGetField(objectApiName: string, fieldApiName: string) {
  return runHandler(
    handleGetField(toApiHandlerContext(getMcpAuth()), objectApiName, fieldApiName),
  );
}
