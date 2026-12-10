"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { ChevronDown, ChevronRight } from "lucide-react";
import * as React from "react";

import {
  deletePermissionProfileAction,
  updatePermissionProfileAction,
} from "@/app/[locale]/dashboard/(configure)/permissions/actions";
import {
  ADMIN_TABLE_FRAME,
} from "@/components/admin/admin-table-styles";
import { useSetupGuide } from "@/components/setup-guide/setup-guide-provider";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import type { CustomObjectSchemaListItem } from "@/lib/workspace/custom-object-schemas";
import type { PermissionProfileDetail } from "@/lib/workspace/permission-profile-service";
import { canDeleteProfile } from "@/lib/workspace/permission-profile-service";
import type {
  FieldPermission,
  ObjectPermission,
  PermissionCapabilities,
} from "@/lib/workspace/permission-profiles";
import { applyRecordDefaultsToAllObjects } from "@/lib/workspace/permission-resolution";
import { cn } from "@/lib/utils";

type PermissionProfileEditorProps = {
  profile: PermissionProfileDetail;
  schemas: CustomObjectSchemaListItem[];
};

function PermissionToggle({
  id,
  label,
  checked,
  disabled,
  onChange,
  showLabel = true,
}: {
  id: string;
  label: string;
  checked: boolean;
  disabled?: boolean;
  onChange: (checked: boolean) => void;
  showLabel?: boolean;
}) {
  return (
    <label
      htmlFor={id}
      className={cn(
        "perm-toggle",
        !showLabel && "perm-toggle--compact",
        disabled && "perm-toggle--disabled",
      )}
    >
      <input
        id={id}
        type="checkbox"
        checked={checked}
        disabled={disabled}
        onChange={(e) => onChange(e.target.checked)}
        className="perm-check"
      />
      <span className={showLabel ? "perm-toggle-label" : "sr-only"}>{label}</span>
    </label>
  );
}

function getObjectPerm(
  capabilities: PermissionCapabilities,
  schemaId: string,
): ObjectPermission {
  return capabilities.objects?.[schemaId] ?? {};
}

function setObjectPerm(
  capabilities: PermissionCapabilities,
  schemaId: string,
  patch: Partial<ObjectPermission>,
): PermissionCapabilities {
  const current = getObjectPerm(capabilities, schemaId);
  const objects = { ...capabilities.objects, [schemaId]: { ...current, ...patch } };
  return { ...capabilities, objects };
}

function getFieldPerm(
  capabilities: PermissionCapabilities,
  schemaId: string,
  fieldApiName: string,
): FieldPermission {
  return capabilities.fields?.[schemaId]?.[fieldApiName] ?? {};
}

function setFieldPerm(
  capabilities: PermissionCapabilities,
  schemaId: string,
  fieldApiName: string,
  patch: Partial<FieldPermission>,
): PermissionCapabilities {
  const schemaFields = { ...(capabilities.fields?.[schemaId] ?? {}) };
  schemaFields[fieldApiName] = { ...getFieldPerm(capabilities, schemaId, fieldApiName), ...patch };
  const fields = { ...capabilities.fields, [schemaId]: schemaFields };
  return { ...capabilities, fields };
}

function resolveObjectToggle(
  capabilities: PermissionCapabilities,
  schemaId: string,
  key: keyof ObjectPermission,
  fallback: boolean,
): boolean {
  const override = capabilities.objects?.[schemaId]?.[key];
  if (override !== undefined) {
    return override;
  }
  return fallback;
}

function resolveFieldToggle(
  capabilities: PermissionCapabilities,
  schemaId: string,
  fieldApiName: string,
  key: keyof FieldPermission,
): boolean {
  const override = capabilities.fields?.[schemaId]?.[fieldApiName]?.[key];
  if (override === false) {
    return false;
  }
  return true;
}

export function PermissionProfileEditor({ profile, schemas }: PermissionProfileEditorProps) {
  const t = useTranslations("configure.permissionProfileEditor");
  const tCommon = useTranslations("common");
  const router = useRouter();
  const { tourActive, activeStep, tourPhase, setTourPhase, completeStepAndContinueTour } =
    useSetupGuide();
  const guidePermissions = tourActive && activeStep?.id === "permissions";
  const [name, setName] = React.useState(profile.name);
  const [description, setDescription] = React.useState(profile.description ?? "");
  const [permissions, setPermissions] = React.useState<PermissionCapabilities>(profile.permissions);
  const [expandedSchemaIds, setExpandedSchemaIds] = React.useState<Set<string>>(() => new Set());
  const [objectSearch, setObjectSearch] = React.useState("");
  const [page, setPage] = React.useState(1);
  const [error, setError] = React.useState<string | null>(null);
  const [pending, startTransition] = React.useTransition();
  const [deletePending, startDeleteTransition] = React.useTransition();
  const [deleteConfirmOpen, setDeleteConfirmOpen] = React.useState(false);

  const locked = profile.isLocked;
  const deletable = canDeleteProfile(profile);
  const inUse = profile.memberCount + profile.pendingInviteCount > 0;

  const recordCreate = permissions.record?.create !== false;
  const recordUpdate = permissions.record?.update !== false;
  const recordDelete = permissions.record?.delete !== false;
  const recordViewFallback = recordCreate || recordUpdate || recordDelete;
  const initialPermissionsJson = React.useMemo(
    () => JSON.stringify(profile.permissions),
    [profile.permissions],
  );
  const permissionsDirty = React.useMemo(
    () => JSON.stringify(permissions) !== initialPermissionsJson,
    [permissions, initialPermissionsJson],
  );
  const filteredSchemas = React.useMemo(() => {
    const query = objectSearch.trim().toLowerCase();
    if (!query) {
      return schemas;
    }
    return schemas.filter(
      (schema) =>
        schema.name.toLowerCase().includes(query) ||
        schema.apiName.toLowerCase().includes(query),
    );
  }, [schemas, objectSearch]);
  const PAGE_SIZE = 15;
  const totalPages = Math.max(1, Math.ceil(filteredSchemas.length / PAGE_SIZE));
  const currentPage = Math.min(page, totalPages);
  const pagedSchemas = React.useMemo(() => {
    const start = (currentPage - 1) * PAGE_SIZE;
    return filteredSchemas.slice(start, start + PAGE_SIZE);
  }, [currentPage, filteredSchemas]);

  const guideObjectSchema = guidePermissions ? (pagedSchemas[0] ?? null) : null;
  const guideMatrixPhases = React.useMemo(
    () =>
      new Set([
        "expand",
        "col-view",
        "col-create",
        "col-update",
        "col-delete",
        "field-read",
        "field-edit",
      ]),
    [],
  );

  // Keep the first object unfolded while walking matrix / field tips.
  React.useEffect(() => {
    if (!guidePermissions || !tourPhase || !guideObjectSchema) return;
    if (!guideMatrixPhases.has(tourPhase)) return;
    // eslint-disable-next-line react-hooks/set-state-in-effect -- tour must open the matrix row for column tips
    setExpandedSchemaIds((prev) => {
      if (prev.has(guideObjectSchema.id)) return prev;
      const next = new Set(prev);
      next.add(guideObjectSchema.id);
      return next;
    });
  }, [guidePermissions, tourPhase, guideObjectSchema, guideMatrixPhases]);

  const [prevObjectSearch, setPrevObjectSearch] = React.useState(objectSearch);
  if (objectSearch !== prevObjectSearch) {
    setPrevObjectSearch(objectSearch);
    if (page !== 1) setPage(1);
  }
  if (page > totalPages && page !== totalPages) {
    setPage(totalPages);
  }

  return (
    <div className="perm-editor flex flex-col gap-[length:var(--space-8)]">
      {locked ? (
        <p className="rounded-[length:var(--radius-sm)] border border-[var(--border-1)] bg-[var(--surface-2)] px-4 py-3 text-sm text-[var(--fg-2)]">
          {t("lockedBanner")}
        </p>
      ) : null}

      {error ? (
        <div
          role="alert"
          className="rounded-[length:var(--radius-sm)] border border-[color-mix(in_oklch,var(--danger)_45%,var(--border-1))] px-3 py-3 text-sm text-[var(--danger)]"
        >
          {error}
        </div>
      ) : null}

      <form
        className="flex w-full flex-col gap-[length:var(--space-6)]"
        onSubmit={(event) => {
          event.preventDefault();
          if (locked) {
            return;
          }
          setError(null);
          startTransition(async () => {
            const result = await updatePermissionProfileAction({
              profileId: profile.id,
              name,
              description: description || null,
              permissions,
            });
            if (!result.ok) {
              const messages: Record<string, string> = {
                locked: t("errors.locked"),
                invalid_name: t("errors.invalid_name"),
                not_found: t("errors.not_found"),
                update_failed: t("errors.update_failed"),
              };
              setError(messages[result.error] ?? t("errors.saveFailed"));
              return;
            }
            if (guidePermissions) {
              completeStepAndContinueTour("permissions");
              return;
            }
            router.refresh();
          });
        }}
      >
        <div className="flex max-w-xl flex-col gap-[length:var(--space-6)]">
        <div>
          <Label htmlFor="edit-profile-name">{t("displayName")}</Label>
          <Input
            id="edit-profile-name"
            value={name}
            onChange={(e) => {
              setName(e.target.value);
            }}
            required
            disabled={locked}
            className="mt-2 h-10"
          />
        </div>
        <div>
          <Label htmlFor="edit-profile-description">{t("description")}</Label>
          <textarea
            id="edit-profile-description"
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            disabled={locked}
            className="mt-2 min-h-[80px] w-full rounded-sm border border-[var(--border-1)] bg-[var(--surface-2)] px-3 py-2 text-sm disabled:opacity-60"
          />
        </div>
        </div>

        {!locked ? (
          <section className="flex flex-col gap-[length:var(--space-4)]">
            <h3 className="text-[length:var(--text-2xs)] font-semibold uppercase tracking-[length:var(--tracking-caps)] text-[var(--fg-3)]">
              {t("globalAccess")}
            </h3>
            <div className="flex flex-wrap gap-[length:var(--space-6)]">
              <PermissionToggle
                id="setup-access"
                label={t("setupAccess")}
                checked={permissions.setup?.access === true}
                onChange={(checked) => {
                  setPermissions((p) => ({
                    ...p,
                    setup: { access: checked },
                  }));
                }}
              />
              <PermissionToggle
                id="record-create"
                label={t("createRecords")}
                checked={recordCreate}
                onChange={(checked) => {
                  setPermissions((p) => ({
                    ...p,
                    record: { ...p.record, create: checked },
                  }));
                }}
              />
              <PermissionToggle
                id="record-update"
                label={t("updateRecords")}
                checked={recordUpdate}
                onChange={(checked) => {
                  setPermissions((p) => ({
                    ...p,
                    record: { ...p.record, update: checked },
                  }));
                }}
              />
              <PermissionToggle
                id="record-delete"
                label={t("deleteRecords")}
                checked={recordDelete}
                onChange={(checked) => {
                  setPermissions((p) => ({
                    ...p,
                    record: { ...p.record, delete: checked },
                  }));
                }}
              />
            </div>
            <div className="flex flex-wrap gap-[length:var(--space-3)]">
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() =>
                  setPermissions((p) =>
                    applyRecordDefaultsToAllObjects(
                      p,
                      schemas.map((s) => s.id),
                    ),
                  )
                }
              >
                {t("applyRecordDefaults")}
              </Button>
            </div>
            <p className="text-[length:var(--text-xs)] text-[var(--fg-3)]">
              {t("recordDefaultsHint")}
            </p>
          </section>
        ) : null}

        {!locked ? (
          <section className="flex flex-col gap-[length:var(--space-4)]">
            <h3 className="text-[length:var(--text-2xs)] font-semibold uppercase tracking-[length:var(--tracking-caps)] text-[var(--fg-3)]">
              {t("features")}
            </h3>
            <p className="text-[length:var(--text-sm)] text-[var(--fg-3)]">
              {t("featuresDescription")}
            </p>
            <div className={cn(ADMIN_TABLE_FRAME, "perm-matrix-frame")}>
              <Table className="perm-matrix">
                <TableHeader>
                  <TableRow>
                    <TableHead>{t("columns.feature")}</TableHead>
                    <TableHead className="perm-matrix-cred">{t("columns.create")}</TableHead>
                    <TableHead className="perm-matrix-cred">{t("columns.read")}</TableHead>
                    <TableHead className="perm-matrix-cred">{t("columns.edit")}</TableHead>
                    <TableHead className="perm-matrix-cred">{t("columns.delete")}</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  <TableRow>
                    <TableCell className="font-medium">{t("featureDashboard")}</TableCell>
                    {(
                      [
                        ["create", "create"],
                        ["read", "read"],
                        ["edit", "edit"],
                        ["delete", "delete"],
                      ] as const
                    ).map(([action, columnKey]) => {
                      const checked =
                        permissions.features?.dashboard?.[action] !== false;
                      return (
                        <TableCell key={action} className="perm-matrix-cred">
                          <PermissionToggle
                            id={`feature-dashboard-${action}`}
                            label={t(`columns.${columnKey}`)}
                            showLabel={false}
                            checked={checked}
                            onChange={(next) =>
                              setPermissions((p) => ({
                                ...p,
                                features: {
                                  ...p.features,
                                  dashboard: {
                                    create: true,
                                    read: true,
                                    edit: true,
                                    delete: true,
                                    ...p.features?.dashboard,
                                    [action]: next,
                                    ...(action === "read" && !next
                                      ? {
                                          create: false,
                                          edit: false,
                                          delete: false,
                                        }
                                      : {}),
                                  },
                                },
                              }))
                            }
                            disabled={
                              action !== "read" &&
                              permissions.features?.dashboard?.read === false
                            }
                          />
                        </TableCell>
                      );
                    })}
                  </TableRow>
                </TableBody>
              </Table>
            </div>
          </section>
        ) : null}

        {!locked ? (
          <section className="flex flex-col gap-[length:var(--space-4)]">
            <h3 className="text-[length:var(--text-2xs)] font-semibold uppercase tracking-[length:var(--tracking-caps)] text-[var(--fg-3)]">
              {t("perObjectAndField")}
            </h3>
            <div className="flex flex-wrap items-center justify-between gap-[length:var(--space-3)]">
              <Input
                value={objectSearch}
                onChange={(e) => setObjectSearch(e.target.value)}
                placeholder={t("searchObjects")}
                className="h-9 w-full max-w-xs"
              />
              {profile.memberCount > 0 ? (
                <Button asChild variant="outline" size="sm">
                  <Link href="/dashboard/members">
                    {t("memberCountLink", { count: profile.memberCount })}
                  </Link>
                </Button>
              ) : null}
            </div>
            <div className={cn(ADMIN_TABLE_FRAME, "perm-matrix-frame")}>
              <Table className="perm-matrix">
                <TableHeader>
                  <TableRow>
                    <TableHead className="perm-matrix-expand" />
                    <TableHead>{t("columns.object")}</TableHead>
                    <TableHead className="perm-matrix-cred">{t("columns.view")}</TableHead>
                    <TableHead className="perm-matrix-cred">{t("columns.create")}</TableHead>
                    <TableHead className="perm-matrix-cred">{t("columns.update")}</TableHead>
                    <TableHead className="perm-matrix-cred">{t("columns.delete")}</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {pagedSchemas.map((schema) => {
                    const expanded = expandedSchemaIds.has(schema.id);
                    const isGuideObject = guideObjectSchema?.id === schema.id;
                    const view = resolveObjectToggle(
                      permissions,
                      schema.id,
                      "view",
                      recordViewFallback,
                    );
                    const create = resolveObjectToggle(
                      permissions,
                      schema.id,
                      "create",
                      recordCreate,
                    );
                    const update = resolveObjectToggle(
                      permissions,
                      schema.id,
                      "update",
                      recordUpdate,
                    );
                    const deletePerm = resolveObjectToggle(
                      permissions,
                      schema.id,
                      "delete",
                      recordDelete,
                    );

                    return (
                      <React.Fragment key={schema.id}>
                        <TableRow>
                          <TableCell className="perm-matrix-expand">
                            <button
                              type="button"
                              className="perm-matrix-expand-btn"
                              aria-expanded={expanded}
                              data-setup-guide={
                                isGuideObject && guidePermissions
                                  ? "permissions--expand"
                                  : undefined
                              }
                              onClick={() => {
                                setExpandedSchemaIds((prev) => {
                                  const next = new Set(prev);
                                  if (next.has(schema.id)) {
                                    next.delete(schema.id);
                                  } else {
                                    next.add(schema.id);
                                  }
                                  return next;
                                });
                                if (isGuideObject && guidePermissions) {
                                  setTourPhase("col-view");
                                }
                              }}
                            >
                              {expanded ? (
                                <ChevronDown className="size-4" aria-hidden />
                              ) : (
                                <ChevronRight className="size-4" aria-hidden />
                              )}
                              <span className="sr-only">
                                {t("toggleFieldsFor", { name: schema.name })}
                              </span>
                            </button>
                          </TableCell>
                          <TableCell className="font-medium">{schema.name}</TableCell>
                          <TableCell
                            className="perm-matrix-cred"
                            data-setup-guide={
                              isGuideObject && guidePermissions
                                ? "permissions--col-view"
                                : undefined
                            }
                          >
                            <PermissionToggle
                              id={`${schema.id}-view`}
                              label={t("columns.view")}
                              showLabel={false}
                              checked={view}
                              onChange={(checked) =>
                                setPermissions((p) =>
                                  setObjectPerm(
                                    p,
                                    schema.id,
                                    checked
                                      ? { view: true }
                                      : {
                                          view: false,
                                          create: false,
                                          update: false,
                                          delete: false,
                                        },
                                  ),
                                )
                              }
                            />
                          </TableCell>
                          <TableCell
                            className="perm-matrix-cred"
                            data-setup-guide={
                              isGuideObject && guidePermissions
                                ? "permissions--col-create"
                                : undefined
                            }
                          >
                            <PermissionToggle
                              id={`${schema.id}-create`}
                              label={t("columns.create")}
                              showLabel={false}
                              checked={view ? create : false}
                              disabled={!view}
                              onChange={(checked) =>
                                setPermissions((p) =>
                                  setObjectPerm(p, schema.id, { create: checked }),
                                )
                              }
                            />
                          </TableCell>
                          <TableCell
                            className="perm-matrix-cred"
                            data-setup-guide={
                              isGuideObject && guidePermissions
                                ? "permissions--col-update"
                                : undefined
                            }
                          >
                            <PermissionToggle
                              id={`${schema.id}-update`}
                              label={t("columns.update")}
                              showLabel={false}
                              checked={view ? update : false}
                              disabled={!view}
                              onChange={(checked) =>
                                setPermissions((p) =>
                                  setObjectPerm(p, schema.id, { update: checked }),
                                )
                              }
                            />
                          </TableCell>
                          <TableCell
                            className="perm-matrix-cred"
                            data-setup-guide={
                              isGuideObject && guidePermissions
                                ? "permissions--col-delete"
                                : undefined
                            }
                          >
                            <PermissionToggle
                              id={`${schema.id}-delete`}
                              label={t("columns.delete")}
                              showLabel={false}
                              checked={view ? deletePerm : false}
                              disabled={!view}
                              onChange={(checked) =>
                                setPermissions((p) =>
                                  setObjectPerm(p, schema.id, { delete: checked }),
                                )
                              }
                            />
                          </TableCell>
                        </TableRow>
                        {expanded
                          ? schema.fields.map((field, fieldIndex) => (
                              <TableRow key={`${schema.id}-${field.apiName}`} className="bg-[var(--surface-1)]">
                                <TableCell className="perm-matrix-expand" />
                                <TableCell className="pl-8 text-[length:var(--text-sm)] text-[var(--fg-2)]">
                                  {field.name}
                                  <span className="ml-2 font-mono text-[length:var(--text-2xs)] text-[var(--fg-4)]">
                                    {field.apiName}
                                  </span>
                                </TableCell>
                                <TableCell
                                  className="perm-matrix-cred"
                                  data-setup-guide={
                                    isGuideObject &&
                                    guidePermissions &&
                                    fieldIndex === 0
                                      ? "permissions--field-read"
                                      : undefined
                                  }
                                >
                                  <PermissionToggle
                                    id={`${schema.id}-${field.apiName}-read`}
                                    label={t("columns.read")}
                                    showLabel={false}
                                    checked={resolveFieldToggle(
                                      permissions,
                                      schema.id,
                                      field.apiName,
                                      "read",
                                    )}
                                    onChange={(checked) =>
                                      setPermissions((p) =>
                                        setFieldPerm(p, schema.id, field.apiName, {
                                          read: checked,
                                          edit: checked
                                            ? resolveFieldToggle(
                                                p,
                                                schema.id,
                                                field.apiName,
                                                "edit",
                                              )
                                            : false,
                                        }),
                                      )
                                    }
                                  />
                                </TableCell>
                                <TableCell className="perm-matrix-cred" />
                                <TableCell
                                  className="perm-matrix-cred"
                                  data-setup-guide={
                                    isGuideObject &&
                                    guidePermissions &&
                                    fieldIndex === 0
                                      ? "permissions--field-edit"
                                      : undefined
                                  }
                                >
                                  <PermissionToggle
                                    id={`${schema.id}-${field.apiName}-edit`}
                                    label={t("columns.edit")}
                                    showLabel={false}
                                    checked={resolveFieldToggle(
                                      permissions,
                                      schema.id,
                                      field.apiName,
                                      "edit",
                                    )}
                                    disabled={
                                      !resolveFieldToggle(
                                        permissions,
                                        schema.id,
                                        field.apiName,
                                        "read",
                                      )
                                    }
                                    onChange={(checked) =>
                                      setPermissions((p) =>
                                        setFieldPerm(p, schema.id, field.apiName, {
                                          edit: checked,
                                        }),
                                      )
                                    }
                                  />
                                </TableCell>
                                <TableCell className="perm-matrix-cred" />
                              </TableRow>
                            ))
                          : null}
                      </React.Fragment>
                    );
                  })}
                  {pagedSchemas.length === 0 ? (
                    <TableRow>
                      <TableCell colSpan={6} className="py-6 text-center text-sm text-[var(--fg-3)]">
                        {t("noSearchResults")}
                      </TableCell>
                    </TableRow>
                  ) : null}
                </TableBody>
              </Table>
            </div>
            {filteredSchemas.length > PAGE_SIZE ? (
              <div className="flex items-center justify-between gap-3 text-sm text-[var(--fg-3)]">
                <span>
                  {t("pagination", { current: currentPage, total: totalPages })}
                </span>
                <div className="flex items-center gap-2">
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    disabled={currentPage <= 1}
                    onClick={() => setPage((p) => Math.max(1, p - 1))}
                  >
                    {t("previous")}
                  </Button>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    disabled={currentPage >= totalPages}
                    onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                  >
                    {tCommon("next")}
                  </Button>
                </div>
              </div>
            ) : null}
          </section>
        ) : null}

        <div className="flex flex-wrap items-center gap-[length:var(--space-4)]">
          {!locked ? (
            <Button
              type="submit"
              disabled={pending || !permissionsDirty}
              data-setup-guide={guidePermissions ? "permissions--save" : undefined}
            >
              {pending ? tCommon("saving") : tCommon("save")}
            </Button>
          ) : null}
          {!locked ? (
            <Button
              type="button"
              variant="outline"
              disabled={pending}
              onClick={() => {
                setName(profile.name);
                setDescription(profile.description ?? "");
                setPermissions(profile.permissions);
                setExpandedSchemaIds(new Set());
                setObjectSearch("");
                setPage(1);
                setError(null);
              }}
            >
              {tCommon("cancel")}
            </Button>
          ) : null}
        </div>
      </form>

      {deletable ? (
        <section className="platform-admin-section border-t border-[var(--border-1)] pt-[length:var(--space-8)]">
          <h3 className="text-[length:var(--text-2xs)] font-semibold uppercase tracking-[length:var(--tracking-caps)] text-[var(--fg-3)]">
            {t("deleteProfile.heading")}
          </h3>
          <p className="mt-2 max-w-prose text-sm text-[var(--fg-3)]">
            {inUse
              ? t("deleteProfile.inUseDescription", {
                  memberCount: profile.memberCount,
                  inviteCount: profile.pendingInviteCount,
                })
              : t("deleteProfile.removeDescription")}
          </p>
          <Button
            type="button"
            variant="destructive"
            className="mt-4"
            disabled={inUse || deletePending}
            onClick={() => setDeleteConfirmOpen(true)}
          >
            {deletePending ? t("deleteProfile.deleting") : t("deleteProfile.button")}
          </Button>
        </section>
      ) : null}

      <ConfirmDialog
        open={deleteConfirmOpen}
        title={t("deleteConfirm.title")}
        description={t.rich("deleteConfirm.description", {
          name: profile.name,
          strong: (chunks) => (
            <span className="font-medium text-[var(--fg-2)]">{chunks}</span>
          ),
        })}
        confirmLabel={t("deleteProfile.button")}
        pending={deletePending}
        onClose={() => {
          if (!deletePending) {
            setDeleteConfirmOpen(false);
          }
        }}
        onConfirm={() => {
          setError(null);
          startDeleteTransition(async () => {
            const result = await deletePermissionProfileAction(profile.id);
            if (!result.ok) {
              const messages: Record<string, string> = {
                in_use: t("deleteErrors.in_use"),
                system_profile: t("deleteErrors.system_profile"),
                not_found: t("deleteErrors.not_found"),
                delete_failed: t("deleteErrors.delete_failed"),
              };
              setError(messages[result.error] ?? t("deleteErrors.failed"));
              return;
            }
            setDeleteConfirmOpen(false);
            router.push("/dashboard/permissions");
            router.refresh();
          });
        }}
      />
    </div>
  );
}
