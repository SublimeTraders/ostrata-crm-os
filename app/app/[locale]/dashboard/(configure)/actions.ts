"use server";

import { revalidatePath } from "next/cache";
import { hasVerifiedTotpFactor, listTotpFactors } from "@/lib/auth/mfa";
import { createClient } from "@/lib/supabase/server";
import { createActionClient } from "@/lib/supabase/server-action";
import { createServiceRoleClient } from "@/lib/supabase/service-role";
import type { FieldType } from "@/lib/workspace/field-types";
import {
  appendFieldToObjectSchema,
  changeFieldTypeOnObjectSchema,
  createCustomObjectSchema,
  deleteCustomObjectSchema,
  removeFieldFromObjectSchema,
  reorderFieldsOnObjectSchema,
  updateCustomObjectApiName,
  updateCustomObjectName,
  updateFieldApiNameOnObjectSchema,
  updateFieldLayoutVisibilityOnObjectSchema,
  updateFieldNameOnObjectSchema,
  updateCurrencyCodeOnObjectSchema,
  updateSelectFieldOptionsOnObjectSchema,
} from "@/lib/workspace/object-schema-mutations";
import type { SelectFieldOption } from "@/lib/workspace/select-field";
import {
  getCustomObjectSchema,
  isUserDeletableObject,
} from "@/lib/workspace/custom-object-schemas";
import { requireWorkspaceAdmin } from "@/lib/workspace/require-workspace-admin";
import { syncSystemCurrencyFieldsToWorkspaceDefault } from "@/lib/workspace/sync-currency-fields";
import {
  getWorkspaceDefaultCurrency,
  updateWorkspaceDefaultCurrency,
  updateWorkspaceDefaultLocale,
  updateWorkspaceMfaRequired,
} from "@/lib/workspace/workspace-settings";
import {
  clearWorkspaceAvatarPath,
  updateWorkspaceBrandingNames,
  WORKSPACE_AVATARS_BUCKET,
} from "@/lib/workspace/workspace-branding";
import {
  updateWorkspaceBillingProfile,
  type WorkspaceBillingProfile,
} from "@/lib/workspace/workspace-billing";
import { CONFIGURE_PATHS } from "@/lib/workspace/configure-paths";

function revalidateConfigure() {
  for (const path of CONFIGURE_PATHS) {
    revalidatePath(path);
  }
  revalidatePath("/dashboard/operations");
  revalidatePath("/dashboard", "layout");
}

export type CreateCustomObjectActionResult =
  | { ok: true; id: string }
  | {
      ok: false;
      error:
        | "invalid_name"
        | "invalid_api_name"
        | "duplicate_name"
        | "duplicate_api_name"
        | "unauthorized"
        | "unknown";
    };

export async function createCustomObjectAction(
  name: string,
  apiName: string,
  attachmentsEnabled = true,
): Promise<CreateCustomObjectActionResult> {
  const membership = await requireWorkspaceAdmin();
  const supabase = await createClient();

  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return { ok: false, error: "unauthorized" };
  }

  const result = await createCustomObjectSchema(
    supabase,
    membership.organizationId,
    user.id,
    name,
    apiName,
    attachmentsEnabled,
  );

  if (!result.ok) {
    return result;
  }

  revalidateConfigure();
  return result;
}

export type CreateSchemaFieldActionResult =
  | { ok: true; apiName: string }
  | {
      ok: false;
      error:
        | "invalid_name"
        | "invalid_api_name"
        | "duplicate_field"
        | "duplicate_api_name"
        | "invalid_lookup"
        | "invalid_options"
        | "invalid_currency"
        | "conflict"
        | "not_found"
        | "unauthorized"
        | "unknown";
    };

export async function createSchemaFieldAction(input: {
  schemaId: string;
  name: string;
  apiName: string;
  type: FieldType;
  required: boolean;
  lookupTargetSchemaId?: string;
  lookupCardinality?: "one" | "many";
  selectOptions?: SelectFieldOption[];
  currencyCode?: string;
  autoNumberFormat?: string;
  autoNumberStart?: number;
}): Promise<CreateSchemaFieldActionResult> {
  const membership = await requireWorkspaceAdmin();
  const supabase = await createClient();

  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return { ok: false, error: "unauthorized" };
  }

  const lookup =
    input.type === "lookup" && input.lookupTargetSchemaId
      ? {
          targetSchemaId: input.lookupTargetSchemaId,
          cardinality: input.lookupCardinality === "many" ? ("many" as const) : ("one" as const),
        }
      : undefined;

  const result = await appendFieldToObjectSchema(
    supabase,
    membership.organizationId,
    user.id,
    input.schemaId,
    {
      name: input.name,
      apiName: input.apiName,
      type: input.type,
      required: input.required,
      lookup,
      selectOptions: input.selectOptions,
      currencyCode: input.currencyCode,
      autoNumberFormat: input.autoNumberFormat,
      autoNumberStart: input.autoNumberStart,
    },
  );

  if (!result.ok) {
    return result;
  }

  revalidateConfigure();
  revalidatePath(`/dashboard/objects/${input.schemaId}`);
  revalidatePath(`/dashboard/fields/${input.schemaId}/${result.apiName}`);
  return result;
}

export type UpdateCurrencyFieldCodeActionResult =
  | { ok: true }
  | {
      ok: false;
      error: "invalid_currency" | "not_currency" | "not_found" | "unauthorized" | "unknown";
    };

export async function updateCurrencyFieldCodeAction(input: {
  schemaId: string;
  fieldApiName: string;
  currencyCode: string;
  currencyDecimals?: number;
}): Promise<UpdateCurrencyFieldCodeActionResult> {
  const membership = await requireWorkspaceAdmin();
  const supabase = await createClient();

  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return { ok: false, error: "unauthorized" };
  }

  const result = await updateCurrencyCodeOnObjectSchema(
    supabase,
    membership.organizationId,
    user.id,
    input.schemaId,
    input.fieldApiName,
    input.currencyCode,
    input.currencyDecimals,
  );

  if (!result.ok) {
    if (
      result.error === "invalid_currency" ||
      result.error === "not_currency" ||
      result.error === "not_found"
    ) {
      return { ok: false, error: result.error };
    }
    return { ok: false, error: "unknown" };
  }

  revalidateConfigure();
  revalidatePath(`/dashboard/objects/${input.schemaId}`);
  revalidatePath(`/dashboard/fields/${input.schemaId}/${input.fieldApiName}`);
  return { ok: true };
}

export type UpdateWorkspaceDefaultCurrencyActionResult =
  | { ok: true }
  | {
      ok: false;
      error: "invalid_currency" | "not_found" | "unauthorized" | "unknown";
    };

export async function updateWorkspaceDefaultCurrencyAction(input: {
  currencyCode: string;
}): Promise<UpdateWorkspaceDefaultCurrencyActionResult> {
  const membership = await requireWorkspaceAdmin();
  const supabase = await createClient();

  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return { ok: false, error: "unauthorized" };
  }

  const previousDefault = await getWorkspaceDefaultCurrency(
    supabase,
    membership.organizationId,
  );

  const result = await updateWorkspaceDefaultCurrency(
    supabase,
    membership.organizationId,
    input.currencyCode,
  );

  if (!result.ok) {
    if (result.error === "invalid_currency" || result.error === "not_found") {
      return { ok: false, error: result.error };
    }
    return { ok: false, error: "unknown" };
  }

  await syncSystemCurrencyFieldsToWorkspaceDefault(
    supabase,
    membership.organizationId,
    user.id,
    previousDefault,
    result.currencyCode,
  );

  revalidateConfigure();
  return { ok: true };
}

export type UpdateWorkspaceDefaultLocaleActionResult =
  | { ok: true }
  | {
      ok: false;
      error: "invalid_locale" | "not_found" | "unauthorized" | "unknown";
    };

export async function updateWorkspaceDefaultLocaleAction(input: {
  locale: string;
}): Promise<UpdateWorkspaceDefaultLocaleActionResult> {
  const membership = await requireWorkspaceAdmin();
  const supabase = await createClient();

  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return { ok: false, error: "unauthorized" };
  }

  const result = await updateWorkspaceDefaultLocale(
    supabase,
    membership.organizationId,
    input.locale,
  );

  if (!result.ok) {
    if (result.error === "invalid_locale" || result.error === "not_found") {
      return { ok: false, error: result.error };
    }
    return { ok: false, error: "unknown" };
  }

  revalidateConfigure();
  return { ok: true };
}

export type EnableWorkspaceMfaActionResult =
  | { ok: true; requiresEnrollment: boolean }
  | { ok: false; error: "not_found" | "unknown" };

/**
 * Turns the workspace MFA policy on. When the acting admin has no verified
 * TOTP factor yet, the caller must send them to /account/mfa (QR enrollment).
 */
export async function enableWorkspaceMfaAction(): Promise<EnableWorkspaceMfaActionResult> {
  const membership = await requireWorkspaceAdmin();
  const supabase = await createClient();

  const result = await updateWorkspaceMfaRequired(
    supabase,
    membership.organizationId,
    true,
  );

  if (!result.ok) {
    return result;
  }

  const factors = await listTotpFactors(supabase);
  const requiresEnrollment = !hasVerifiedTotpFactor(factors);

  revalidateConfigure();
  return { ok: true, requiresEnrollment };
}

export type DisableWorkspaceMfaActionResult =
  | { ok: true }
  | {
      ok: false;
      error: "invalid_code" | "verify_failed" | "not_found" | "unknown";
    };

/**
 * Turns the workspace MFA policy off. When the acting admin has a verified
 * TOTP factor, the current 6-digit code is required and the factor is
 * unenrolled — otherwise the enrolled-factor gate would keep demanding MFA
 * even with the policy off.
 */
export async function disableWorkspaceMfaAction(input: {
  code: string;
}): Promise<DisableWorkspaceMfaActionResult> {
  const membership = await requireWorkspaceAdmin();
  const supabase = await createActionClient();

  const factors = await listTotpFactors(supabase);
  const verifiedFactors = factors.filter((factor) => factor.status === "verified");

  if (verifiedFactors.length > 0) {
    const code = input.code.trim();
    if (!/^\d{6}$/.test(code)) {
      return { ok: false, error: "invalid_code" };
    }

    const factorId = verifiedFactors[0].id;
    const { data: challenge, error: challengeError } = await supabase.auth.mfa.challenge({
      factorId,
    });
    if (challengeError || !challenge) {
      return { ok: false, error: "verify_failed" };
    }

    const { error: verifyError } = await supabase.auth.mfa.verify({
      factorId,
      challengeId: challenge.id,
      code,
    });
    if (verifyError) {
      return { ok: false, error: "invalid_code" };
    }

    for (const factor of verifiedFactors) {
      const { error: unenrollError } = await supabase.auth.mfa.unenroll({
        factorId: factor.id,
      });
      if (unenrollError) {
        console.error("[workspace] disableWorkspaceMfa unenroll", unenrollError);
        return { ok: false, error: "unknown" };
      }
    }
  }

  const result = await updateWorkspaceMfaRequired(
    supabase,
    membership.organizationId,
    false,
  );

  if (!result.ok) {
    return result;
  }

  revalidateConfigure();
  return { ok: true };
}

export type UpdateWorkspaceBrandingNamesActionResult =
  | { ok: true }
  | {
      ok: false;
      error:
        | "invalid_workspace_name"
        | "invalid_pilot_name"
        | "not_found"
        | "unauthorized"
        | "unknown";
    };

export async function updateWorkspaceBrandingNamesAction(input: {
  workspaceName: string;
  pilotName: string;
}): Promise<UpdateWorkspaceBrandingNamesActionResult> {
  const membership = await requireWorkspaceAdmin();
  const supabase = await createClient();

  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return { ok: false, error: "unauthorized" };
  }

  const result = await updateWorkspaceBrandingNames(
    supabase,
    membership.organizationId,
    input,
  );

  if (!result.ok) {
    if (
      result.error === "invalid_workspace_name" ||
      result.error === "invalid_pilot_name" ||
      result.error === "not_found"
    ) {
      return { ok: false, error: result.error };
    }
    return { ok: false, error: "unknown" };
  }

  revalidateConfigure();
  return { ok: true };
}

export type UpdateWorkspaceBillingActionResult =
  | { ok: true }
  | {
      ok: false;
      error: "invalid_email" | "invalid_country" | "not_found" | "unauthorized" | "unknown";
    };

export async function updateWorkspaceBillingAction(
  input: WorkspaceBillingProfile,
): Promise<UpdateWorkspaceBillingActionResult> {
  const membership = await requireWorkspaceAdmin();
  const supabase = await createClient();

  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return { ok: false, error: "unauthorized" };
  }

  const result = await updateWorkspaceBillingProfile(
    supabase,
    membership.organizationId,
    input,
  );

  if (!result.ok) {
    if (result.error === "invalid_email" || result.error === "invalid_country") {
      return { ok: false, error: result.error };
    }
    if (result.error === "not_found") {
      return { ok: false, error: "not_found" };
    }
    return { ok: false, error: "unknown" };
  }

  revalidateConfigure();
  return { ok: true };
}

export type ClearWorkspaceAvatarActionResult =
  | { ok: true }
  | { ok: false; error: "not_found" | "unauthorized" | "unknown" };

export async function clearWorkspaceAvatarAction(): Promise<ClearWorkspaceAvatarActionResult> {
  const membership = await requireWorkspaceAdmin();
  const supabase = await createClient();

  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return { ok: false, error: "unauthorized" };
  }

  const { data: org } = await supabase
    .from("organizations")
    .select("avatar_path")
    .eq("id", membership.organizationId)
    .maybeSingle();

  const previousPath = org?.avatar_path;

  const result = await clearWorkspaceAvatarPath(supabase, membership.organizationId);
  if (!result.ok) {
    return { ok: false, error: result.error === "not_found" ? "not_found" : "unknown" };
  }

  if (previousPath) {
    await createServiceRoleClient()
      .storage.from(WORKSPACE_AVATARS_BUCKET)
      .remove([previousPath]);
  }

  revalidateConfigure();
  return { ok: true };
}

export type DeleteSchemaFieldActionResult =
  | { ok: true }
  | {
      ok: false;
      error: "not_found" | "not_deletable" | "conflict" | "unauthorized" | "unknown";
    };

export type UpdateSelectFieldOptionsActionResult =
  | { ok: true }
  | {
      ok: false;
      error:
        | "not_found"
        | "not_select"
        | "invalid_options"
        | "unauthorized"
        | "unknown";
    };

export async function updateSelectFieldOptionsAction(input: {
  schemaId: string;
  fieldApiName: string;
  options: SelectFieldOption[];
}): Promise<UpdateSelectFieldOptionsActionResult> {
  const membership = await requireWorkspaceAdmin();
  const supabase = await createClient();

  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return { ok: false, error: "unauthorized" };
  }

  const result = await updateSelectFieldOptionsOnObjectSchema(
    supabase,
    membership.organizationId,
    user.id,
    input.schemaId,
    input.fieldApiName,
    input.options,
  );

  if (!result.ok) {
    if (result.error === "invalid_options") {
      return { ok: false, error: "invalid_options" };
    }
    if (result.error === "not_select" || result.error === "not_found") {
      return { ok: false, error: result.error };
    }
    return { ok: false, error: "unknown" };
  }

  revalidateConfigure();
  revalidatePath(`/dashboard/objects/${input.schemaId}`);
  revalidatePath(`/dashboard/fields/${input.schemaId}/${input.fieldApiName}`);
  return { ok: true };
}

export type ReorderObjectSchemaFieldsActionResult =
  | { ok: true }
  | {
      ok: false;
      error: "not_found" | "invalid_order" | "unauthorized" | "unknown";
    };

export async function reorderObjectSchemaFieldsAction(input: {
  schemaId: string;
  orderedFieldApiNames: string[];
}): Promise<ReorderObjectSchemaFieldsActionResult> {
  const membership = await requireWorkspaceAdmin();
  const supabase = await createClient();

  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return { ok: false, error: "unauthorized" };
  }

  const result = await reorderFieldsOnObjectSchema(
    supabase,
    membership.organizationId,
    user.id,
    input.schemaId,
    input.orderedFieldApiNames,
  );

  if (!result.ok) {
    if (result.error === "not_found" || result.error === "invalid_order") {
      return { ok: false, error: result.error };
    }
    return { ok: false, error: "unknown" };
  }

  revalidateConfigure();
  revalidatePath(`/dashboard/objects/${input.schemaId}`);
  return { ok: true };
}

export async function deleteSchemaFieldAction(input: {
  schemaId: string;
  fieldApiName: string;
}): Promise<DeleteSchemaFieldActionResult> {
  const membership = await requireWorkspaceAdmin();
  const supabase = await createClient();

  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return { ok: false, error: "unauthorized" };
  }

  const result = await removeFieldFromObjectSchema(
    supabase,
    membership.organizationId,
    user.id,
    input.schemaId,
    input.fieldApiName,
  );

  if (!result.ok) {
    return result;
  }

  revalidateConfigure();
  revalidatePath(`/dashboard/objects/${input.schemaId}`);
  revalidatePath(`/dashboard/fields/${input.schemaId}/${input.fieldApiName}`);
  return result;
}

export type DeleteCustomObjectActionResult =
  | { ok: true; recordsDeleted: number }
  | {
      ok: false;
      error: "not_found" | "not_deletable" | "unauthorized" | "unknown";
    };

export async function deleteCustomObjectAction(input: {
  schemaId: string;
}): Promise<DeleteCustomObjectActionResult> {
  const membership = await requireWorkspaceAdmin();
  const supabase = await createClient();

  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return { ok: false, error: "unauthorized" };
  }

  const { data: schema, error: lookupError } = await getCustomObjectSchema(
    supabase,
    membership.organizationId,
    input.schemaId,
  );

  if (lookupError) {
    return { ok: false, error: "unknown" };
  }

  if (!schema) {
    return { ok: false, error: "not_found" };
  }

  if (!isUserDeletableObject(schema)) {
    return { ok: false, error: "not_deletable" };
  }

  const result = await deleteCustomObjectSchema(
    supabase,
    membership.organizationId,
    input.schemaId,
    { isDefault: schema.isDefault },
  );

  if (!result.ok) {
    return result;
  }

  revalidateConfigure();
  revalidatePath(`/dashboard/objects/${input.schemaId}`, "page");
  return result;
}

export type UpdateCustomObjectApiNameActionResult =
  | { ok: true; apiName: string }
  | {
      ok: false;
      error:
        | "not_found"
        | "invalid_api_name"
        | "duplicate_api_name"
        | "not_modifiable"
        | "conflict"
        | "unauthorized"
        | "unknown";
    };

export async function updateCustomObjectApiNameAction(input: {
  schemaId: string;
  apiName: string;
}): Promise<UpdateCustomObjectApiNameActionResult> {
  const membership = await requireWorkspaceAdmin();
  const supabase = await createClient();

  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return { ok: false, error: "unauthorized" };
  }

  const result = await updateCustomObjectApiName(
    supabase,
    membership.organizationId,
    user.id,
    input.schemaId,
    input.apiName,
  );

  if (!result.ok) {
    return result;
  }

  revalidateConfigure();
  revalidatePath(`/dashboard/objects/${input.schemaId}`, "page");
  return result;
}

export type UpdateCustomObjectNameActionResult =
  | { ok: true; name: string }
  | {
      ok: false;
      error:
        | "not_found"
        | "invalid_name"
        | "duplicate_name"
        | "not_modifiable"
        | "conflict"
        | "unauthorized"
        | "unknown";
    };

export async function updateCustomObjectNameAction(input: {
  schemaId: string;
  name: string;
}): Promise<UpdateCustomObjectNameActionResult> {
  const membership = await requireWorkspaceAdmin();
  const supabase = await createClient();

  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return { ok: false, error: "unauthorized" };
  }

  const result = await updateCustomObjectName(
    supabase,
    membership.organizationId,
    user.id,
    input.schemaId,
    input.name,
  );

  if (!result.ok) {
    return result;
  }

  revalidateConfigure();
  revalidatePath(`/dashboard/objects/${input.schemaId}`, "page");
  return result;
}

export type UpdateSchemaFieldNameActionResult =
  | { ok: true; name: string }
  | {
      ok: false;
      error:
        | "not_found"
        | "not_modifiable"
        | "invalid_name"
        | "duplicate_field"
        | "conflict"
        | "unauthorized"
        | "unknown";
    };

export async function updateSchemaFieldNameAction(input: {
  schemaId: string;
  fieldApiName: string;
  name: string;
}): Promise<UpdateSchemaFieldNameActionResult> {
  const membership = await requireWorkspaceAdmin();
  const supabase = await createClient();

  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return { ok: false, error: "unauthorized" };
  }

  const result = await updateFieldNameOnObjectSchema(
    supabase,
    membership.organizationId,
    user.id,
    input.schemaId,
    input.fieldApiName,
    input.name,
  );

  if (!result.ok) {
    return result;
  }

  revalidateConfigure();
  revalidatePath(`/dashboard/objects/${input.schemaId}`);
  revalidatePath(`/dashboard/fields/${input.schemaId}/${input.fieldApiName}`);
  return result;
}

export type UpdateSchemaFieldApiNameActionResult =
  | { ok: true; apiName: string }
  | {
      ok: false;
      error:
        | "not_found"
        | "not_modifiable"
        | "invalid_api_name"
        | "duplicate_api_name"
        | "conflict"
        | "unauthorized"
        | "unknown";
    };

export async function updateSchemaFieldApiNameAction(input: {
  schemaId: string;
  fieldApiName: string;
  apiName: string;
}): Promise<UpdateSchemaFieldApiNameActionResult> {
  const membership = await requireWorkspaceAdmin();
  const supabase = await createClient();

  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return { ok: false, error: "unauthorized" };
  }

  const result = await updateFieldApiNameOnObjectSchema(
    supabase,
    membership.organizationId,
    user.id,
    input.schemaId,
    input.fieldApiName,
    input.apiName,
  );

  if (!result.ok) {
    return result;
  }

  revalidateConfigure();
  revalidatePath(`/dashboard/objects/${input.schemaId}`);
  revalidatePath(`/dashboard/fields/${input.schemaId}/${input.fieldApiName}`);
  if (result.apiName !== input.fieldApiName) {
    revalidatePath(`/dashboard/fields/${input.schemaId}/${result.apiName}`);
  }
  return result;
}

export type ChangeSchemaFieldTypeActionResult =
  | { ok: true }
  | {
      ok: false;
      error:
        | "not_found"
        | "not_modifiable"
        | "invalid_conversion"
        | "conflict"
        | "unauthorized"
        | "unknown";
    };

export async function changeSchemaFieldTypeAction(input: {
  schemaId: string;
  fieldApiName: string;
  newType: FieldType;
}): Promise<ChangeSchemaFieldTypeActionResult> {
  const membership = await requireWorkspaceAdmin();
  const supabase = await createClient();

  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return { ok: false, error: "unauthorized" };
  }

  const result = await changeFieldTypeOnObjectSchema(
    supabase,
    membership.organizationId,
    user.id,
    input.schemaId,
    input.fieldApiName,
    input.newType,
  );

  if (!result.ok) {
    return result;
  }

  revalidateConfigure();
  revalidatePath(`/dashboard/objects/${input.schemaId}`);
  revalidatePath(`/dashboard/fields/${input.schemaId}/${input.fieldApiName}`);
  return result;
}

export type UpdateSchemaFieldLayoutVisibilityActionResult =
  | { ok: true; hiddenFromLayout: boolean }
  | {
      ok: false;
      error: "not_found" | "required_field_cannot_hide" | "conflict" | "unauthorized" | "unknown";
    };

export async function updateSchemaFieldLayoutVisibilityAction(input: {
  schemaId: string;
  fieldApiName: string;
  hiddenFromLayout: boolean;
}): Promise<UpdateSchemaFieldLayoutVisibilityActionResult> {
  const membership = await requireWorkspaceAdmin();
  const supabase = await createClient();

  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return { ok: false, error: "unauthorized" };
  }

  const result = await updateFieldLayoutVisibilityOnObjectSchema(
    supabase,
    membership.organizationId,
    user.id,
    input.schemaId,
    input.fieldApiName,
    input.hiddenFromLayout,
  );

  if (!result.ok) {
    return result;
  }

  revalidateConfigure();
  revalidatePath(`/dashboard/objects/${input.schemaId}`);
  revalidatePath(`/dashboard/fields/${input.schemaId}/${input.fieldApiName}`);
  revalidatePath("/dashboard/operations");
  return result;
}
