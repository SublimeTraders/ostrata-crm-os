"use server";

import { revalidatePath } from "next/cache";
import { getTranslations } from "next-intl/server";

import { createClient } from "@/lib/supabase/server";
import { listCustomObjectSchemasEnsuringDefaults } from "@/lib/workspace/custom-object-schemas";
import {
  createWebForm,
  deleteWebForm,
  getWebFormDetail,
  listWebFormSubmissions,
  listWebFormsForOrg,
  loadWebFormBuilderContext,
  publishWebForm,
  publishWebFormChanges,
  updateWebFormDefinition,
} from "@/lib/workspace/web-forms";
import {
  DEFAULT_WEB_FORM_DEFINITION,
  type WebFormDefinition,
} from "@/lib/workspace/web-form-types";
import { requireWorkspaceAdmin } from "@/lib/workspace/require-workspace-admin";

function revalidateForms(formId?: string) {
  revalidatePath("/dashboard/forms");
  if (formId) {
    revalidatePath(`/dashboard/forms/${formId}`);
  }
}

export async function listWebFormsAction() {
  const membership = await requireWorkspaceAdmin();
  const supabase = await createClient();

  try {
    const forms = await listWebFormsForOrg(supabase, membership.organizationId);
    return { ok: true as const, forms };
  } catch (error) {
    console.error("[forms] list", error);
    return { ok: false as const, error: "load_failed" as const };
  }
}

export async function listWebFormObjectsAction() {
  const membership = await requireWorkspaceAdmin();
  const supabase = await createClient();

  try {
    const { data: schemas } = await listCustomObjectSchemasEnsuringDefaults(
      supabase,
      membership.organizationId,
    );
    return {
      ok: true as const,
      objects: schemas.map((schema) => ({
        id: schema.id,
        name: schema.name,
        apiName: schema.apiName,
      })),
    };
  } catch (error) {
    console.error("[forms] objects", error);
    return { ok: false as const, error: "load_failed" as const };
  }
}

export async function createWebFormAction(input: { name: string; schemaId: string }) {
  const membership = await requireWorkspaceAdmin();
  const supabase = await createClient();
  const t = await getTranslations("configure.formsEditor");

  const result = await createWebForm({
    supabase,
    organizationId: membership.organizationId,
    userId: membership.userId,
    name: input.name,
    schemaId: input.schemaId,
    definition: {
      ...DEFAULT_WEB_FORM_DEFINITION,
      submitLabel: t("defaultSubmit"),
      successMessage: t("defaultSuccess"),
    },
  });

  if (!result.ok) {
    return { ok: false as const, error: result.error };
  }

  revalidateForms(result.id);
  return { ok: true as const, id: result.id };
}

export async function getWebFormBuilderAction(formId: string) {
  const membership = await requireWorkspaceAdmin();
  const supabase = await createClient();

  try {
    const context = await loadWebFormBuilderContext(
      supabase,
      membership.organizationId,
      formId,
    );

    if (!context.ok) {
      return { ok: false as const, error: context.error };
    }

    return {
      ok: true as const,
      form: context.form,
      schema: context.schema,
    };
  } catch (error) {
    console.error("[forms] builder load", error);
    return { ok: false as const, error: "load_failed" as const };
  }
}

export async function saveWebFormAction(input: {
  formId: string;
  name?: string;
  definition?: WebFormDefinition;
}) {
  const membership = await requireWorkspaceAdmin();
  const supabase = await createClient();

  const result = await updateWebFormDefinition({
    supabase,
    organizationId: membership.organizationId,
    userId: membership.userId,
    formId: input.formId,
    name: input.name,
    definition: input.definition,
  });

  if (!result.ok) {
    return { ok: false as const, error: result.error };
  }

  revalidateForms(input.formId);
  return { ok: true as const };
}

export async function publishWebFormAction(input: { formId: string; publish: boolean }) {
  const membership = await requireWorkspaceAdmin();
  const supabase = await createClient();

  const result = await publishWebForm({
    supabase,
    organizationId: membership.organizationId,
    userId: membership.userId,
    formId: input.formId,
    publish: input.publish,
  });

  if (!result.ok) {
    return { ok: false as const, error: result.error };
  }

  revalidateForms(input.formId);
  return { ok: true as const };
}

export async function publishWebFormChangesAction(input: { formId: string }) {
  const membership = await requireWorkspaceAdmin();
  const supabase = await createClient();

  const result = await publishWebFormChanges({
    supabase,
    organizationId: membership.organizationId,
    userId: membership.userId,
    formId: input.formId,
  });

  if (!result.ok) {
    return { ok: false as const, error: result.error };
  }

  revalidateForms(input.formId);
  return { ok: true as const };
}

export async function deleteWebFormAction(formId: string) {
  const membership = await requireWorkspaceAdmin();
  const supabase = await createClient();

  const result = await deleteWebForm({
    supabase,
    organizationId: membership.organizationId,
    formId,
  });

  if (!result.ok) {
    return { ok: false as const, error: result.error };
  }

  revalidateForms();
  return { ok: true as const };
}

export async function listWebFormSubmissionsAction(formId: string) {
  const membership = await requireWorkspaceAdmin();
  const supabase = await createClient();

  try {
    const form = await getWebFormDetail(supabase, membership.organizationId, formId);
    if (!form) {
      return { ok: false as const, error: "not_found" as const };
    }

    const submissions = await listWebFormSubmissions(
      supabase,
      membership.organizationId,
      formId,
    );

    return { ok: true as const, form, submissions };
  } catch (error) {
    console.error("[forms] submissions", error);
    return { ok: false as const, error: "load_failed" as const };
  }
}
