"use client";

import { useCallback, useEffect, useMemo, useRef, useState, useTransition } from "react";
import { useLocale, useTranslations } from "next-intl";
import { Check, Columns3, LayoutList, Plus, Search, X } from "lucide-react";

import {
  createPilotRecordAction,
  discardPilotRecordAction,
  getPilotRecordListMetaAction,
} from "@/app/[locale]/dashboard/operations/actions";
import {
  createStandardViewCompanyDraftAction,
  getStandardViewCompanyCreateGateAction,
  importStandardViewCompanyDirigeantsAction,
} from "@/app/[locale]/dashboard/views/standard-company-create-actions";
import {
  listStandardViewRecordsAction,
  saveStandardViewUserPreferencesAction,
  updateStandardViewRecordFieldAction,
  type StandardViewDetailPayload,
} from "@/app/[locale]/dashboard/views/standard-actions";
import {
  createDashboardAction,
  deleteDashboardAction,
  loadDashboardBuilderAction,
  renameDashboardAction,
} from "@/app/[locale]/dashboard/views/dashboard-actions";
import { DashboardBuilder } from "@/components/dashboards/dashboard-builder";
import { isDashboardsSchema } from "@/components/dashboards/is-dashboards-schema";
import type { PageLayout } from "@/lib/dashboards/types";
import { StandardViewFilterBar } from "@/components/standard-views/standard-view-filter-bar";
import {
  buildStandardViewSystemFilterFields,
} from "@/lib/standard-views/system-filter-fields";
import { PAGE_LAYOUT_ID_FIELD } from "@/lib/dashboards/types";
import { StandardViewKanban } from "@/components/standard-views/standard-view-kanban";
import { StandardViewList } from "@/components/standard-views/standard-view-list";
import { StandardViewRecordPanel } from "@/components/standard-views/standard-view-record-panel";
import { StandardViewTableSkeleton } from "@/components/standard-views/standard-view-table-skeleton";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { Input } from "@/components/ui/input";
import { NATIVE_DIALOG_CLASS, useNativeDialog } from "@/components/ui/native-dialog";
import { PageJumpControls } from "@/components/ui/page-jump-controls";
import {
  ROW_ACTIONS_MENU_DANGER_ITEM_CLASS,
  ROW_ACTIONS_MENU_ITEM_CLASS,
  RowActionsMenu,
} from "@/components/workspace/row-actions-menu";
import type { AppLocale } from "@/i18n/config";
import { serializeRecordForMeta } from "@/lib/operations/record-display";
import type { PilotRecordCard } from "@/lib/operations/types";
import type { PilotRecordListItem } from "@/lib/workspace/pilot-records";
import {
  buildLookupRecordHref,
  parseStandardViewRecordDeepLink,
  resolveLinkedRecordOpen,
} from "@/lib/standard-views/record-deep-link";
import {
  STANDARD_VIEW_PAGE_SIZES,
  type StandardViewPageSize,
  type StandardViewStoredFilter,
  type StandardViewType,
} from "@/lib/standard-views/types";
import { cn } from "@/lib/utils";

type StandardViewWorkspaceProps = {
  detail: StandardViewDetailPayload;
  initialRecords: PilotRecordListItem[];
  initialTotalMatched?: number;
  initialTruncated?: boolean;
  /** Parent already loaded records for this view — skip remount refetch. */
  skipInitialRecordsFetch?: boolean;
  compact?: boolean;
  /** Hide duplicate title when parent shell already shows it. */
  hideTitle?: boolean;
  /** schemaId → standard view id for lookup deep links. */
  viewIdBySchemaId?: ReadonlyMap<string, string>;
  /** Open this record's panel on mount (Operations overlay / in-app Open). */
  initialOpenRecordId?: string | null;
  /** Cross-object Open from a record panel (parent can switch the overlay). */
  onOpenLinkedRecord?: (targetSchemaId: string, recordId: string) => void;
  onOpenFullPage?: () => void;
  onCloneToLive?: () => void;
  cloning?: boolean;
  onListMetaChange?: (meta: {
    totalMatched: number;
    truncated: boolean;
    objectName: string;
  }) => void;
  onRecordsChange?: (records: PilotRecordListItem[]) => void;
};

type PanelState =
  | { mode: "edit"; recordId: string }
  | {
      mode: "create";
      /** Null while Companies registry wizard runs inside the sidebar. */
      card: PilotRecordCard | null;
      companyWizard?: boolean;
      importDirigeantsSiren?: string | null;
    };

function asPanelListItem(card: PilotRecordCard): PilotRecordListItem {
  return {
    id: card.id,
    name: card.name,
    customData: card.customData,
    createdAt: card.createdAt ?? null,
    updatedAt: card.updatedAt,
    createdBy: null,
    updatedBy: null,
    createdByLabel: card.createdByLabel,
    updatedByLabel: card.updatedByLabel,
  };
}

export function StandardViewWorkspace({
  detail,
  initialRecords,
  initialTotalMatched,
  initialTruncated = false,
  skipInitialRecordsFetch = false,
  compact = false,
  hideTitle = false,
  viewIdBySchemaId,
  initialOpenRecordId = null,
  onOpenLinkedRecord: onOpenLinkedRecordProp,
  onOpenFullPage,
  onCloneToLive,
  cloning,
  onListMetaChange,
  onRecordsChange,
}: StandardViewWorkspaceProps) {
  const t = useTranslations("views.standard");
  const tDash = useTranslations("Dashboards");
  const locale = useLocale() as AppLocale;
  const isDashboards = isDashboardsSchema(detail.schema);
  const [records, setRecords] = useState(initialRecords);
  const [layout, setLayout] = useState(detail.layout);
  const [filtersArePersonal, setFiltersArePersonal] = useState(
    detail.prefs?.filters != null,
  );
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState<StandardViewPageSize>(25);
  const [totalMatched, setTotalMatched] = useState(
    initialTotalMatched ?? initialRecords.length,
  );
  const [truncated, setTruncated] = useState(initialTruncated);
  const [sortField, setSortField] = useState<string | null>(null);
  const [sortDir, setSortDir] = useState<"asc" | "desc">("asc");
  const [panel, setPanel] = useState<PanelState | null>(null);
  /**
   * Open-panel record kept outside the filtered list. Deep links and filter
   * refreshes must not close the modify pane when the row is not in results.
   */
  const [panelRecord, setPanelRecord] = useState<PilotRecordListItem | null>(null);
  const [dashboardBuilder, setDashboardBuilder] = useState<{
    recordId: string;
    title: string;
    layout: PageLayout;
    schemas: Array<{ id: string; name: string; apiName: string }>;
    initialEditing?: boolean;
  } | null>(null);
  const [dashboardPendingDelete, setDashboardPendingDelete] =
    useState<PilotRecordListItem | null>(null);
  const [dashboardPendingRename, setDashboardPendingRename] =
    useState<PilotRecordListItem | null>(null);
  const [dashboardRenameTitle, setDashboardRenameTitle] = useState("");
  const [dashboardActionPending, setDashboardActionPending] = useState(false);
  const renameDialogRef = useNativeDialog(dashboardPendingRename !== null);
  const [registryEnrichEnabled, setRegistryEnrichEnabled] = useState(false);
  const [registryGateReady, setRegistryGateReady] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const [creating, startCreate] = useTransition();
  const createGenRef = useRef(0);
  const [columnPickerOpen, setColumnPickerOpen] = useState(false);
  const searchReadyRef = useRef(false);
  const skipRecordsSyncRef = useRef(true);
  const onRecordsChangeRef = useRef(onRecordsChange);
  onRecordsChangeRef.current = onRecordsChange;
  const viewIdRef = useRef(detail.view.id);
  viewIdRef.current = detail.view.id;
  const columnsRef = useRef(layout.columns);
  columnsRef.current = layout.columns;
  const lastSavedColumnsRef = useRef(layout.columns);
  const pendingColumnsSaveRef = useRef<string[] | null>(null);
  const columnSaveTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const columnSaveSeqRef = useRef(0);
  const filterSaveSeqRef = useRef(0);

  function persistUserPrefs(input: {
    columns?: string[] | null;
    filters?: StandardViewStoredFilter[] | null;
    preferredViewType?: StandardViewType | null;
  }) {
    return saveStandardViewUserPreferencesAction({
      viewId: viewIdRef.current,
      columns: input.columns !== undefined ? input.columns : columnsRef.current,
      filters: input.filters,
      preferredViewType: input.preferredViewType,
    });
  }

  function flushColumnSaveTimer() {
    if (columnSaveTimerRef.current) {
      clearTimeout(columnSaveTimerRef.current);
      columnSaveTimerRef.current = null;
    }
    columnSaveSeqRef.current += 1;
  }

  function scheduleColumnSave(columns: string[]) {
    pendingColumnsSaveRef.current = columns;
    flushColumnSaveTimer();
    columnSaveTimerRef.current = setTimeout(() => {
      columnSaveTimerRef.current = null;
      const toSave = pendingColumnsSaveRef.current;
      if (!toSave) return;
      const seq = ++columnSaveSeqRef.current;
      void persistUserPrefs({ columns: toSave }).then((result) => {
        if (seq !== columnSaveSeqRef.current) return;
        if (!result.ok) {
          setError(result.error);
          columnsRef.current = lastSavedColumnsRef.current;
          pendingColumnsSaveRef.current = null;
          setLayout((prev) => ({ ...prev, columns: lastSavedColumnsRef.current }));
          return;
        }
        lastSavedColumnsRef.current = toSave;
        if (pendingColumnsSaveRef.current === toSave) {
          pendingColumnsSaveRef.current = null;
        }
      });
    }, 200);
  }

  useEffect(() => {
    if (skipRecordsSyncRef.current) {
      skipRecordsSyncRef.current = false;
      return;
    }
    onRecordsChangeRef.current?.(records);
  }, [records]);

  useEffect(() => {
    return () => {
      if (columnSaveTimerRef.current) {
        clearTimeout(columnSaveTimerRef.current);
      }
      const pendingCols = pendingColumnsSaveRef.current;
      if (pendingCols) {
        void saveStandardViewUserPreferencesAction({
          viewId: viewIdRef.current,
          columns: pendingCols,
        });
      }
    };
  }, []);

  const selected = useMemo(() => {
    if (!panel || panel.mode !== "edit") return null;
    const fromList = records.find((r) => r.id === panel.recordId);
    if (fromList) return fromList;
    if (panelRecord?.id === panel.recordId) return panelRecord;
    return null;
  }, [records, panel, panelRecord]);

  const openDashboardBuilder = useCallback((recordId: string) => {
    startTransition(async () => {
      setError(null);
      const loaded = await loadDashboardBuilderAction({ recordId });
      if (!loaded.ok) {
        setError(loaded.error || tDash("builderError"));
        return;
      }
      setPanel(null);
      setPanelRecord(null);
      setDashboardBuilder({
        recordId: loaded.recordId,
        title: loaded.title,
        layout: loaded.layout,
        schemas: loaded.schemas,
      });
    });
  }, [tDash]);

  const openEditPanel = useCallback((recordId: string, row?: PilotRecordListItem | null) => {
    if (isDashboards) {
      openDashboardBuilder(recordId);
      return;
    }
    const fromList = row ?? records.find((r) => r.id === recordId) ?? null;
    setPanel({ mode: "edit", recordId });
    setPanelRecord(fromList);
    if (fromList) {
      return;
    }
    void getPilotRecordListMetaAction({
      schemaId: detail.schema.id,
      recordId,
    }).then((result) => {
      if (!result.ok) return;
      const card = result.meta.records[0];
      if (!card) return;
      setPanelRecord(asPanelListItem(card));
    });
  }, [records, isDashboards, openDashboardBuilder, detail.schema.id]);

  function beginRenameDashboard(record: PilotRecordListItem) {
    setDashboardPendingRename(record);
    setDashboardRenameTitle(record.name?.trim() || tDash("untitled"));
  }

  async function confirmRenameDashboard() {
    if (!dashboardPendingRename) return;
    setDashboardActionPending(true);
    setError(null);
    const result = await renameDashboardAction({
      recordId: dashboardPendingRename.id,
      title: dashboardRenameTitle,
    });
    setDashboardActionPending(false);
    if (!result.ok) {
      setError(result.error);
      return;
    }
    setRecords((prev) =>
      prev.map((row) =>
        row.id === dashboardPendingRename.id
          ? { ...row, name: result.title, updatedAt: new Date().toISOString() }
          : row,
      ),
    );
    setDashboardPendingRename(null);
  }

  async function confirmDeleteDashboard() {
    if (!dashboardPendingDelete) return;
    setDashboardActionPending(true);
    setError(null);
    const result = await deleteDashboardAction({
      recordId: dashboardPendingDelete.id,
    });
    setDashboardActionPending(false);
    if (!result.ok) {
      setError(result.error);
      return;
    }
    const deletedId = dashboardPendingDelete.id;
    setDashboardPendingDelete(null);
    setRecords((prev) => prev.filter((row) => row.id !== deletedId));
    setTotalMatched((n) => Math.max(0, n - 1));
    if (dashboardBuilder?.recordId === deletedId) {
      setDashboardBuilder(null);
    }
  }

  const resolveLookupHref = useCallback(
    (targetSchemaId: string, recordId: string) =>
      buildLookupRecordHref({
        locale,
        schemaId: targetSchemaId,
        recordId,
        viewIdBySchemaId: viewIdBySchemaId ?? new Map(),
      }),
    [locale, viewIdBySchemaId],
  );

  const openLinkedRecord = useCallback(
    (targetSchemaId: string, recordId: string) => {
      const resolved = resolveLinkedRecordOpen({
        targetSchemaId,
        currentSchemaId: detail.schema.id,
        recordId,
        locale,
        viewIdBySchemaId: viewIdBySchemaId ?? new Map(),
      });
      if (resolved.kind === "same-panel") {
        openEditPanel(resolved.recordId);
        return;
      }
      if (onOpenLinkedRecordProp) {
        onOpenLinkedRecordProp(targetSchemaId, recordId);
        return;
      }
      window.location.assign(resolved.href);
    },
    [
      detail.schema.id,
      locale,
      openEditPanel,
      onOpenLinkedRecordProp,
      viewIdBySchemaId,
    ],
  );

  const consumedRecordDeepLinkRef = useRef<string | null>(null);

  useEffect(() => {
    if (typeof window === "undefined") return;
    const parsed = parseStandardViewRecordDeepLink(
      `${window.location.pathname}${window.location.search}`,
    );
    if (!parsed?.recordId) return;
    if (consumedRecordDeepLinkRef.current === parsed.recordId) return;
    consumedRecordDeepLinkRef.current = parsed.recordId;
    const recordId = parsed.recordId;

    const url = new URL(window.location.href);
    url.searchParams.delete("record");
    window.history.replaceState(
      window.history.state,
      "",
      `${url.pathname}${url.search}${url.hash}`,
    );

    openEditPanel(recordId);
  }, [detail.schema.id, detail.view.id, detail.schema.apiName, detail.schema.name, openEditPanel]);

  const consumedInitialRecordRef = useRef<string | null>(null);
  useEffect(() => {
    if (!initialOpenRecordId) return;
    if (consumedInitialRecordRef.current === initialOpenRecordId) return;
    consumedInitialRecordRef.current = initialOpenRecordId;
    openEditPanel(initialOpenRecordId);
  }, [initialOpenRecordId, openEditPanel]);

  useEffect(() => {
    let cancelled = false;
    setRegistryGateReady(false);
    void getStandardViewCompanyCreateGateAction({
      schemaId: detail.schema.id,
    }).then((gate) => {
      if (cancelled || !gate.ok) return;
      setRegistryEnrichEnabled(gate.useRegistryWizard);
      setRegistryGateReady(true);
    });
    return () => {
      cancelled = true;
    };
  }, [detail.schema.id]);

  const systemFields = useMemo(
    () =>
      buildStandardViewSystemFilterFields({
        created: t("systemFieldCreated"),
        createdBy: t("systemFieldCreatedBy"),
        lastModified: t("systemFieldLastModified"),
        lastModifiedBy: t("systemFieldLastModifiedBy"),
      }),
    [t],
  );

  const fieldByApi = useMemo(() => {
    const map = new Map(detail.schema.fields.map((f) => [f.apiName, f]));
    for (const field of systemFields) {
      if (!map.has(field.apiName)) {
        map.set(field.apiName, field);
      }
    }
    return map;
  }, [detail.schema.fields, systemFields]);

  const filterFields = useMemo(
    () => [...detail.schema.fields, ...systemFields],
    [detail.schema.fields, systemFields],
  );

  const columnPickerFields = useMemo(() => {
    const schemaFields = isDashboards
      ? detail.schema.fields.filter((f) => f.apiName !== PAGE_LAYOUT_ID_FIELD)
      : detail.schema.fields;
    return [...schemaFields, ...systemFields];
  }, [detail.schema.fields, isDashboards, systemFields]);

  const refresh = useCallback(
    (opts?: {
      search?: string;
      page?: number;
      pageSize?: StandardViewPageSize;
      sortField?: string | null;
      sortDir?: "asc" | "desc";
      forKanban?: boolean;
    }) => {
      const nextSearch = opts?.search ?? search;
      const nextPage = opts?.page ?? page;
      const nextPageSize = opts?.pageSize ?? pageSize;
      const nextSortField = opts?.sortField === undefined ? sortField : opts.sortField;
      const nextSortDir = opts?.sortDir ?? sortDir;
      const forKanban =
        opts?.forKanban ??
        (layout.viewType === "kanban" && Boolean(layout.kanbanFieldApiName));

      startTransition(async () => {
        const result = await listStandardViewRecordsAction({
          viewId: detail.view.id,
          searchQuery: nextSearch,
          page: forKanban ? 1 : nextPage,
          pageSize: forKanban ? 100 : nextPageSize,
          sortField: nextSortField,
          sortDir: nextSortDir,
          unpaginated: forKanban,
        });
        if (!result.ok) {
          setError(result.error);
          return;
        }
        setError(null);
        setRecords(result.records);
        setLayout({
          ...result.layout,
          columns: columnsRef.current,
        });
        setTotalMatched(result.totalMatched);
        setTruncated(result.truncated);
        setFiltersArePersonal(result.filtersArePersonal);
        if (!forKanban) {
          setPage(result.page);
          setPageSize(result.pageSize as StandardViewPageSize);
        }
        onListMetaChange?.({
          totalMatched: result.totalMatched,
          truncated: result.truncated,
          objectName: detail.schema.name,
        });
      });
    },
    [
      detail.view.id,
      detail.schema.name,
      search,
      page,
      pageSize,
      sortField,
      sortDir,
      layout.viewType,
      layout.kanbanFieldApiName,
      onListMetaChange,
    ],
  );

  useEffect(() => {
    onListMetaChange?.({
      totalMatched,
      truncated,
      objectName: detail.schema.name,
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps -- seed parent meta once per mount
  }, [detail.view.id]);

  useEffect(() => {
    if (skipInitialRecordsFetch) return;
    setSearch("");
    refresh({
      search: "",
      page: 1,
      forKanban: layout.viewType === "kanban" && Boolean(layout.kanbanFieldApiName),
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps -- mount / view id only
  }, [detail.view.id, skipInitialRecordsFetch]);

  useEffect(() => {
    if (!searchReadyRef.current) {
      searchReadyRef.current = true;
      return;
    }
    const timer = window.setTimeout(() => {
      setPage(1);
      refresh({ search, page: 1 });
    }, 300);
    return () => window.clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- debounce typing only
  }, [search]);

  function setViewType(viewType: StandardViewType) {
    flushColumnSaveTimer();
    const columnsToKeep = columnsRef.current;
    pendingColumnsSaveRef.current = null;
    startTransition(async () => {
      const result = await persistUserPrefs({
        preferredViewType: viewType,
        columns: columnsToKeep,
      });
      if (!result.ok) {
        setError(result.error);
        return;
      }
      lastSavedColumnsRef.current = columnsToKeep;
      setLayout((prev) => ({ ...prev, viewType }));
      setPage(1);
      refresh({ page: 1, forKanban: viewType === "kanban" });
    });
  }

  function toggleColumn(apiName: string) {
    const current = columnsRef.current;
    const next = current.includes(apiName)
      ? current.filter((c) => c !== apiName)
      : [...current, apiName];
    columnsRef.current = next;
    setLayout((prev) => ({ ...prev, columns: next }));
    scheduleColumnSave(next);
  }

  function saveFilters(next: StandardViewStoredFilter[]) {
    flushColumnSaveTimer();
    const columnsToKeep = columnsRef.current;
    pendingColumnsSaveRef.current = null;
    const previousFilters = layout.filters;
    const previousPersonal = filtersArePersonal;
    setLayout((prev) => ({ ...prev, filters: next }));
    setFiltersArePersonal(true);
    setPage(1);
    const seq = ++filterSaveSeqRef.current;
    void persistUserPrefs({ filters: next, columns: columnsToKeep }).then((result) => {
      if (seq !== filterSaveSeqRef.current) return;
      if (!result.ok) {
        setError(result.error);
        setLayout((prev) => ({ ...prev, filters: previousFilters }));
        setFiltersArePersonal(previousPersonal);
        return;
      }
      lastSavedColumnsRef.current = columnsToKeep;
      refresh({ page: 1 });
    });
  }

  function resetFiltersToDefaults() {
    flushColumnSaveTimer();
    const columnsToKeep = columnsRef.current;
    pendingColumnsSaveRef.current = null;
    const previousPersonal = filtersArePersonal;
    setFiltersArePersonal(false);
    setPage(1);
    const seq = ++filterSaveSeqRef.current;
    void persistUserPrefs({ filters: null, columns: columnsToKeep }).then((result) => {
      if (seq !== filterSaveSeqRef.current) return;
      if (!result.ok) {
        setError(result.error);
        setFiltersArePersonal(previousPersonal);
        return;
      }
      lastSavedColumnsRef.current = columnsToKeep;
      refresh({ page: 1 });
    });
  }

  function onSort(fieldApiName: string) {
    let nextField: string | null = fieldApiName;
    let nextDir: "asc" | "desc" = "asc";
    if (sortField === fieldApiName) {
      if (sortDir === "asc") nextDir = "desc";
      else {
        nextField = null;
        nextDir = "asc";
      }
    }
    setSortField(nextField);
    setSortDir(nextDir);
    setPage(1);
    refresh({ page: 1, sortField: nextField, sortDir: nextDir });
  }

  async function onFieldChange(
    recordId: string,
    values: Record<string, string>,
  ): Promise<boolean> {
    const result = await updateStandardViewRecordFieldAction({
      viewId: detail.view.id,
      recordId,
      values,
    });
    if (!result.ok) {
      setError(result.error);
      return false;
    }
    setRecords((prev) => prev.map((r) => (r.id === recordId ? result.record : r)));
    setPanelRecord((prev) =>
      prev?.id === recordId ? { ...prev, ...result.record } : prev,
    );
    return true;
  }

  function openCreatePanel(card: PilotRecordCard, importDirigeantsSiren?: string | null) {
    setPanelRecord(null);
    setPanel({
      mode: "create",
      card,
      companyWizard: false,
      importDirigeantsSiren: importDirigeantsSiren ?? null,
    });
  }

  function closePanel() {
    createGenRef.current += 1;
    setPanel(null);
    setPanelRecord(null);
  }

  function startNewRecord() {
    if (!detail.permissions.canCreate || creating) return;
    setError(null);

    if (isDashboards) {
      startCreate(async () => {
        const created = await createDashboardAction({ title: tDash("untitled") });
        if (!created.ok) {
          setError(created.error);
          return;
        }
        setDashboardBuilder({
          recordId: created.recordId,
          title: created.layout.name || tDash("untitled"),
          layout: created.layout,
          schemas: detail.schemas.map((s) => ({
            id: s.id,
            name: s.name,
            apiName: s.apiName,
          })),
          initialEditing: true,
        });
        setRecords((prev) => [
          {
            id: created.recordId,
            name: created.layout.name || tDash("untitled"),
            customData: { page_layout_id: created.layoutId, position: 0 },
            createdAt: new Date().toISOString(),
            updatedAt: new Date().toISOString(),
            createdBy: null,
            updatedBy: null,
          },
          ...prev,
        ]);
        setTotalMatched((n) => n + 1);
      });
      return;
    }

    const createGen = ++createGenRef.current;

    async function finishDraftCreate() {
      const result = await createPilotRecordAction({
        schemaId: detail.schema.id,
        values: {},
      });
      if (createGen !== createGenRef.current) {
        if (result.ok) {
          void discardPilotRecordAction({
            schemaId: detail.schema.id,
            recordId: result.record.id,
          });
        }
        return;
      }
      if (!result.ok) {
        setError(result.error);
        setPanel(null);
        return;
      }
      openCreatePanel(serializeRecordForMeta(detail.schema, result.record));
    }

    // Prefetched gate — open panel immediately when known; await only if still loading.
    if (registryGateReady && registryEnrichEnabled) {
      setPanelRecord(null);
      setPanel({ mode: "create", card: null, companyWizard: true });
      return;
    }

    if (registryGateReady && !registryEnrichEnabled) {
      setPanelRecord(null);
      setPanel({ mode: "create", card: null, companyWizard: false });
      startCreate(async () => {
        await finishDraftCreate();
      });
      return;
    }

    startCreate(async () => {
      const gate = await getStandardViewCompanyCreateGateAction({
        schemaId: detail.schema.id,
      });
      if (createGen !== createGenRef.current) return;
      if (!gate.ok) {
        setError(gate.error);
        return;
      }
      setRegistryEnrichEnabled(gate.useRegistryWizard);
      setRegistryGateReady(true);
      if (gate.useRegistryWizard) {
        setPanelRecord(null);
        setPanel({ mode: "create", card: null, companyWizard: true });
        return;
      }
      setPanelRecord(null);
      setPanel({ mode: "create", card: null, companyWizard: false });
      await finishDraftCreate();
    });
  }

  function completeCompanyCreateStandard(companyName: string) {
    startCreate(async () => {
      setError(null);
      const result = await createStandardViewCompanyDraftAction({
        schemaId: detail.schema.id,
        values: { name: companyName },
      });
      if (!result.ok) {
        setError(result.error);
        return;
      }
      openCreatePanel(serializeRecordForMeta(detail.schema, result.record));
    });
  }

  function completeCompanyCreateEnriched(companyName: string, siren: string) {
    startCreate(async () => {
      setError(null);
      const result = await createStandardViewCompanyDraftAction({
        schemaId: detail.schema.id,
        values: { name: companyName },
        registrySiren: siren,
      });
      if (!result.ok) {
        setError(result.error);
        return;
      }
      openCreatePanel(
        serializeRecordForMeta(detail.schema, result.record),
        result.importDirigeantsSiren,
      );
    });
  }

  function handleRecordDeleted(recordId: string) {
    setRecords((prev) => prev.filter((r) => r.id !== recordId));
    const nextMatched = Math.max(0, totalMatched - 1);
    setTotalMatched(nextMatched);
    // Call parent outside any setState updater — updating StandardViewsApp
    // during Workspace's reducer run triggers "setState while rendering".
    onListMetaChange?.({
      totalMatched: nextMatched,
      truncated,
      objectName: detail.schema.name,
    });
    closePanel();
  }

  const totalPages = Math.max(1, Math.ceil(totalMatched / pageSize));
  const isKanban = layout.viewType === "kanban" && Boolean(layout.kanbanFieldApiName);
  const countLabel = truncated
    ? t("recordCountTruncated", { count: totalMatched })
    : t("recordCount", { count: totalMatched });

  return (
    <div className="flex h-full min-h-0 min-w-0 flex-col gap-[length:var(--space-3)]">
      <div className="flex min-w-0 flex-col gap-[length:var(--space-2)]">
        {!hideTitle ? (
          <div className="flex min-w-0 items-start justify-between gap-[length:var(--space-2)]">
            <div className="min-w-0 flex-1">
              <h2
                className="truncate text-[length:var(--text-lg)] font-semibold text-[var(--fg-1)]"
                title={detail.view.title}
              >
                {detail.view.title}
              </h2>
              <p className="truncate text-[length:var(--text-xs)] text-[var(--fg-3)]">
                {t("objectSource", { name: detail.schema.name })}
              </p>
            </div>
            <p
              className="shrink-0 text-[length:var(--text-sm)] font-semibold tabular-nums text-[var(--fg-2)]"
              title={t("recordCountHint")}
            >
              {countLabel}
            </p>
          </div>
        ) : null}

        {detail.permissions.canCreate ||
        layout.allowedTypes.length > 1 ||
        (!isDashboards && onCloneToLive) ||
        onOpenFullPage ? (
          <div className="flex min-w-0 flex-wrap items-center justify-end gap-[length:var(--space-2)]">
            {detail.permissions.canCreate ? (
              <Button
                type="button"
                size="sm"
                className="min-w-0"
                onClick={startNewRecord}
                disabled={creating || panel?.mode === "create"}
              >
                <Plus className="size-4 shrink-0" aria-hidden />
                <span className="truncate">
                  {isDashboards ? tDash("newDashboard") : t("newRecord")}
                </span>
              </Button>
            ) : null}
            {layout.allowedTypes.length > 1 ? (
              <div
                className="flex shrink-0 rounded-[var(--radius-md)] border border-[var(--border-1)] bg-[var(--surface-2)] p-0.5"
                role="group"
                aria-label={t("viewType")}
              >
                <Button
                  type="button"
                  size="sm"
                  variant="ghost"
                  className={
                    layout.viewType === "list"
                      ? "bg-[var(--surface-1)] text-[var(--fg-1)] shadow-[var(--shadow-1)] hover:bg-[var(--surface-1)] hover:text-[var(--fg-1)]"
                      : "text-[var(--fg-3)] hover:text-[var(--fg-1)]"
                  }
                  onClick={() => setViewType("list")}
                  aria-pressed={layout.viewType === "list"}
                >
                  <LayoutList className="size-4" />
                  <span className="sr-only sm:not-sr-only sm:ml-1">{t("list")}</span>
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant="ghost"
                  className={
                    layout.viewType === "kanban"
                      ? "bg-[var(--surface-1)] text-[var(--fg-1)] shadow-[var(--shadow-1)] hover:bg-[var(--surface-1)] hover:text-[var(--fg-1)]"
                      : "text-[var(--fg-3)] hover:text-[var(--fg-1)]"
                  }
                  onClick={() => setViewType("kanban")}
                  aria-pressed={layout.viewType === "kanban"}
                >
                  <Columns3 className="size-4" />
                  <span className="sr-only sm:not-sr-only sm:ml-1">{t("kanban")}</span>
                </Button>
              </div>
            ) : null}
            {!isDashboards && onCloneToLive ? (
              <Button
                type="button"
                size="sm"
                variant="outline"
                className="min-w-0"
                onClick={onCloneToLive}
                disabled={cloning}
              >
                <span className="truncate">{cloning ? t("cloning") : t("cloneToLive")}</span>
              </Button>
            ) : null}
            {onOpenFullPage ? (
              <Button
                type="button"
                size="sm"
                variant="outline"
                className="min-w-0"
                onClick={onOpenFullPage}
              >
                <span className="truncate">{t("openFullPage")}</span>
              </Button>
            ) : null}
          </div>
        ) : null}
      </div>

      <div className="flex min-w-0 flex-col gap-[length:var(--space-2)] sm:flex-row sm:items-center">
        <label className="relative w-full shrink-0 sm:max-w-[16rem]">
          <Search className="pointer-events-none absolute left-2 top-1/2 size-4 -translate-y-1/2 text-[var(--fg-4)]" />
          <input
            className="w-full rounded-[var(--radius-md)] border border-[var(--border-1)] bg-[var(--surface-1)] py-2 pl-8 pr-8 text-[length:var(--text-sm)] text-[var(--fg-1)]"
            placeholder={t("searchPlaceholder")}
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            aria-label={t("searchPlaceholder")}
          />
          {search ? (
            <button
              type="button"
              className="absolute right-2 top-1/2 -translate-y-1/2 text-[var(--fg-4)]"
              onClick={() => setSearch("")}
              aria-label={t("clearSearch")}
            >
              <X className="size-4" />
            </button>
          ) : null}
        </label>
        <div className="min-w-0 w-full flex-1">
          <StandardViewFilterBar
            fields={filterFields}
            filters={layout.filters}
            filtersArePersonal={filtersArePersonal}
            onChange={saveFilters}
            onResetDefaults={resetFiltersToDefaults}
          />
        </div>
        <Button
          type="button"
          size="sm"
          variant={columnPickerOpen ? "secondary" : "outline"}
          className="shrink-0 self-start sm:self-center"
          aria-expanded={columnPickerOpen}
          aria-controls="sv-column-picker"
          onClick={() => setColumnPickerOpen((v) => !v)}
        >
          {t("columns")}
        </Button>
      </div>

      {columnPickerOpen ? (
        <div
          id="sv-column-picker"
          className="rounded-[length:var(--radius-md)] border border-[var(--border-1)] bg-[var(--surface-1)] shadow-[var(--shadow-2)]"
          role="group"
          aria-label={t("columns")}
        >
          <div className="flex items-center justify-between gap-3 border-b border-[var(--border-1)] px-[length:var(--space-4)] py-[length:var(--space-3)]">
            <div className="min-w-0">
              <p className="text-[length:var(--text-sm)] font-semibold text-[var(--fg-1)]">
                {t("columns")}
              </p>
              <p className="text-[length:var(--text-xs)] text-[var(--fg-3)]">
                {t("columnsHint", { count: layout.columns.length })}
              </p>
            </div>
            <Button
              type="button"
              size="sm"
              variant="ghost"
              onClick={() => setColumnPickerOpen(false)}
            >
              {t("done")}
            </Button>
          </div>
          <div className="flex flex-wrap gap-[length:var(--space-2)] p-[length:var(--space-4)]">
            {columnPickerFields.map((field) => {
              const selected = layout.columns.includes(field.apiName);
              return (
                <button
                  key={field.apiName}
                  type="button"
                  aria-pressed={selected}
                  onClick={() => toggleColumn(field.apiName)}
                  className={cn(
                    "inline-flex items-center gap-1.5 rounded-[length:var(--radius-sm)] border px-2.5 py-1.5 text-[length:var(--text-sm)] transition-colors",
                    selected
                      ? "border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--fg-1)]"
                      : "border-[var(--border-1)] bg-[var(--surface-2)] text-[var(--fg-2)] hover:border-[var(--border-2)] hover:bg-[var(--surface-3)] hover:text-[var(--fg-1)]",
                  )}
                >
                  <span
                    className={cn(
                      "flex size-4 shrink-0 items-center justify-center rounded-[length:var(--radius-xs)] border",
                      selected
                        ? "border-[var(--accent)] bg-[var(--accent)] text-[var(--accent-fg)]"
                        : "border-[var(--border-2)] bg-[var(--surface-1)]",
                    )}
                    aria-hidden
                  >
                    {selected ? <Check className="size-2.5" strokeWidth={3} /> : null}
                  </span>
                  {field.name}
                </button>
              );
            })}
          </div>
        </div>
      ) : null}

      {error ? (
        <p className="text-[length:var(--text-sm)] text-[var(--danger)]" role="alert">
          {error}
        </p>
      ) : null}

      <div
        className={`min-h-0 min-w-0 flex-1 overflow-y-auto overflow-x-hidden ${compact ? "max-h-[70vh]" : ""}`}
      >
        {pending && records.length === 0 && !isKanban ? (
          <StandardViewTableSkeleton
            columns={Math.max(layout.columns.length, 3)}
            rows={10}
            label={t("loading")}
          />
        ) : isKanban ? (
          <StandardViewKanban
            records={records}
            columns={layout.columns}
            fieldByApi={fieldByApi}
            schemas={detail.schemas}
            resolveLookupHref={resolveLookupHref}
            kanbanFieldApiName={layout.kanbanFieldApiName!}
            picklistOptions={
              detail.picklistFields.find((p) => p.apiName === layout.kanbanFieldApiName)
                ?.options ?? []
            }
            canUpdate={detail.permissions.canUpdate}
            canEditKanbanField={
              detail.fieldEdit[layout.kanbanFieldApiName!] !== false
            }
            onSelect={(id) => openEditPanel(id)}
            onStageChange={(recordId, fieldApiName, value) => {
              void onFieldChange(recordId, { [fieldApiName]: value });
            }}
          />
        ) : (
          <StandardViewList
            records={records}
            columns={layout.columns}
            fieldByApi={fieldByApi}
            schemas={detail.schemas}
            resolveLookupHref={resolveLookupHref}
            sortField={sortField}
            sortDir={sortDir}
            onSort={onSort}
            onSelect={(id) => openEditPanel(id)}
            canUpdate={detail.permissions.canUpdate}
            fieldEdit={detail.fieldEdit}
            onFieldChange={onFieldChange}
            emptyLabel={t("noRecords")}
            renderRowActions={
              isDashboards
                ? (record) => (
                    <RowActionsMenu
                      ariaLabel={tDash("dashboardActions", { title: record.name || tDash("untitled") })}
                      triggerIcon="moreVertical"
                      triggerVariant="ghost"
                      triggerSize="sm"
                      menuHeight={96}
                    >
                      {(closeMenu) => (
                        <>
                          <button
                            type="button"
                            className={ROW_ACTIONS_MENU_ITEM_CLASS}
                            onClick={() => {
                              closeMenu();
                              beginRenameDashboard(record);
                            }}
                          >
                            {tDash("renameDashboard")}
                          </button>
                          <button
                            type="button"
                            className={ROW_ACTIONS_MENU_DANGER_ITEM_CLASS}
                            onClick={() => {
                              closeMenu();
                              setDashboardPendingDelete(record);
                            }}
                          >
                            {tDash("deleteDashboard")}
                          </button>
                        </>
                      )}
                    </RowActionsMenu>
                  )
                : undefined
            }
          />
        )}
      </div>

      {!isKanban ? (
        <div className="flex min-w-0 flex-col gap-2 border-t border-[var(--border-1)] pt-[length:var(--space-2)] sm:flex-row sm:flex-wrap sm:items-center sm:justify-between">
          <label className="flex items-center gap-2 text-[length:var(--text-sm)] text-[var(--fg-2)]">
            <span>{t("pageSize")}</span>
            <select
              className="rounded-[var(--radius-md)] border border-[var(--border-1)] bg-[var(--surface-1)] px-2 py-1 text-[var(--fg-1)]"
              value={pageSize}
              disabled={pending}
              onChange={(e) => {
                const next = Number(e.target.value) as StandardViewPageSize;
                setPageSize(next);
                setPage(1);
                refresh({ page: 1, pageSize: next });
              }}
            >
              {STANDARD_VIEW_PAGE_SIZES.map((size) => (
                <option key={size} value={size}>
                  {size}
                </option>
              ))}
            </select>
          </label>
          <PageJumpControls
            className="w-full min-w-0 sm:w-auto"
            page={page}
            totalPages={totalPages}
            disabled={pending}
            prevLabel={t("prevPage")}
            nextLabel={t("nextPage")}
            pageOfLabel={t("pageOf", { page, totalPages })}
            goToPageLabel={(target) => t("goToPage", { page: target })}
            onPageChange={(next) => {
              setPage(next);
              refresh({ page: next });
            }}
          />
        </div>
      ) : null}

      {panel?.mode === "edit" && selected ? (
        <StandardViewRecordPanel
          mode="edit"
          record={selected}
          schema={detail.schema}
          schemas={detail.schemas}
          canUpdate={detail.permissions.canUpdate}
          canCreate={detail.permissions.canCreate}
          canDelete={detail.permissions.canDelete}
          registryEnrichEnabled={registryEnrichEnabled}
          onClose={closePanel}
          onRecordDeleted={handleRecordDeleted}
          onOpenLinkedRecord={openLinkedRecord}
          viewIdBySchemaId={viewIdBySchemaId}
          onRecordUpdated={(updated) => {
            setPanelRecord((prev) =>
              prev?.id === updated.id ? { ...prev, ...updated } : prev,
            );
            setRecords((prev) =>
              prev.map((r) => (r.id === updated.id ? { ...r, ...updated } : r)),
            );
          }}
        />
      ) : null}

      {panel?.mode === "create" ? (
        <StandardViewRecordPanel
          mode="create"
          createCard={panel.card}
          companyCreateWizard={Boolean(panel.companyWizard && !panel.card)}
          wizardPending={creating}
          onCompanyCreateStandard={completeCompanyCreateStandard}
          onCompanyCreateEnriched={completeCompanyCreateEnriched}
          schema={detail.schema}
          schemas={detail.schemas}
          canUpdate={detail.permissions.canUpdate}
          canCreate={detail.permissions.canCreate}
          canDelete={detail.permissions.canDelete}
          onClose={closePanel}
          onRecordDeleted={handleRecordDeleted}
          onOpenLinkedRecord={openLinkedRecord}
          onRecordUpdated={() => undefined}
          onCreateDiscarded={() => {
            closePanel();
            refresh();
          }}
          onCreateConfirmed={(updated) => {
            const sirenForImport =
              panel.mode === "create" ? panel.importDirigeantsSiren ?? null : null;
            const asListItem: PilotRecordListItem = {
              id: updated.id,
              name: updated.name,
              customData: updated.customData,
              createdAt: updated.createdAt ?? null,
              updatedAt: updated.updatedAt,
              createdBy: null,
              updatedBy: null,
              createdByLabel: updated.createdByLabel,
              updatedByLabel: updated.updatedByLabel,
            };
            setRecords((prev) => {
              if (prev.some((r) => r.id === asListItem.id)) {
                return prev.map((r) => (r.id === asListItem.id ? { ...r, ...asListItem } : r));
              }
              return [asListItem, ...prev];
            });
            setPanelRecord(asListItem);

            if (sirenForImport) {
              startCreate(async () => {
                const importResult = await importStandardViewCompanyDirigeantsAction({
                  companySchemaId: detail.schema.id,
                  companyRecordId: updated.id,
                  siren: sirenForImport,
                });
                if (!importResult.ok) {
                  setError(importResult.error);
                }
                setPanel({ mode: "edit", recordId: updated.id });
              });
              return;
            }

            setPanel({ mode: "edit", recordId: updated.id });
          }}
        />
      ) : null}

      {dashboardBuilder ? (
        <div className="fixed inset-0 z-50 flex flex-col bg-[var(--surface-0)]">
          <DashboardBuilder
            recordId={dashboardBuilder.recordId}
            initialTitle={dashboardBuilder.title}
            initialLayout={dashboardBuilder.layout}
            schemas={dashboardBuilder.schemas}
            initialEditing={dashboardBuilder.initialEditing}
            onClose={() => {
              setDashboardBuilder(null);
              refresh({ page });
            }}
            onSaved={() => {
              refresh({ page });
            }}
          />
        </div>
      ) : null}

      <ConfirmDialog
        open={dashboardPendingDelete !== null}
        title={tDash("deleteDashboardTitle")}
        description={
          dashboardPendingDelete
            ? tDash("deleteDashboardBody", {
                title: dashboardPendingDelete.name || tDash("untitled"),
              })
            : null
        }
        confirmLabel={tDash("deleteDashboardConfirm")}
        pending={dashboardActionPending}
        onClose={() => {
          if (!dashboardActionPending) setDashboardPendingDelete(null);
        }}
        onConfirm={() => {
          void confirmDeleteDashboard();
        }}
      />

      <dialog
        ref={renameDialogRef}
        className={NATIVE_DIALOG_CLASS}
        onClose={() => {
          if (!dashboardActionPending) setDashboardPendingRename(null);
        }}
        onCancel={(event) => {
          event.preventDefault();
          if (!dashboardActionPending) setDashboardPendingRename(null);
        }}
      >
        {dashboardPendingRename ? (
          <div className="flex flex-col gap-[length:var(--space-6)] p-[length:var(--space-7)]">
            <header className="flex flex-col gap-[length:var(--space-2)]">
              <h2 className="text-[length:var(--text-lg)] font-semibold tracking-[var(--tracking-snug)] text-[var(--fg-1)]">
                {tDash("renameDashboardTitle")}
              </h2>
              <p className="text-[length:var(--text-sm)] text-[var(--fg-3)]">
                {tDash("renameDashboardBody")}
              </p>
            </header>
            <Input
              value={dashboardRenameTitle}
              onChange={(e) => setDashboardRenameTitle(e.target.value)}
              aria-label={tDash("renameDashboard")}
              autoFocus
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  e.preventDefault();
                  void confirmRenameDashboard();
                }
              }}
            />
            <div className="flex flex-col-reverse gap-[length:var(--space-3)] sm:flex-row sm:justify-end">
              <Button
                type="button"
                variant="secondary"
                disabled={dashboardActionPending}
                onClick={() => setDashboardPendingRename(null)}
              >
                {tDash("cancel")}
              </Button>
              <Button
                type="button"
                disabled={dashboardActionPending}
                onClick={() => void confirmRenameDashboard()}
              >
                {dashboardActionPending
                  ? tDash("renamingDashboard")
                  : tDash("renameDashboardConfirm")}
              </Button>
            </div>
          </div>
        ) : null}
      </dialog>
    </div>
  );
}
