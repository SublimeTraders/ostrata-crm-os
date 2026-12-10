import {
  applyLiveViewThemeToHtml,
  applyLiveViewLocaleToHtml,
  buildLiveViewBaseStyleBlock,
  type LiveViewTheme,
} from "@/lib/live-views/live-view-base-styles";
import { buildLiveViewActionBindingsScript } from "@/lib/live-views/live-view-action-bindings";
import { buildLiveViewDataRuntimeScript } from "@/lib/live-views/live-view-data-runtime";
import { buildLiveViewFeedbackRuntimeScript } from "@/lib/live-views/live-view-feedback-runtime";
import { buildLiveViewFieldEditorRuntimeScript } from "@/lib/live-views/live-view-field-editor-runtime";
import { buildLiveViewModalRuntimeScript } from "@/lib/live-views/live-view-modal-runtime";
import { buildLiveViewInteractionGuardScript } from "@/lib/live-views/live-view-interaction-guard";
import { buildLiveViewKanbanScript } from "@/lib/live-views/live-view-kanban-runtime";
import { buildLiveViewRecordInteractionsScript } from "@/lib/live-views/live-view-record-interactions";
import { buildLiveViewRefreshRuntimeScript } from "@/lib/live-views/live-view-refresh-runtime";
import { buildLiveViewChartRuntimeScript } from "@/lib/live-views/live-view-chart-runtime";
import { buildLiveViewAnalyticsRuntimeScript } from "@/lib/live-views/live-view-analytics-runtime";
import { buildLiveViewBootRuntimeScript } from "@/lib/live-views/live-view-boot-runtime";
import { finalizeLiveViewDataBindings } from "@/lib/live-views/live-view-data-bindings";
import {
  relocateStoredInlineScripts,
  stripExternalScriptTags,
} from "@/lib/live-views/sanitize-html";
import { buildLiveViewElementPickerScript } from "@/lib/live-views/live-view-element-picker";
import { buildLiveViewRelatedRecordsRuntimeScript } from "@/lib/live-views/live-view-related-records-runtime";
import { buildLiveViewRuntimeHelpersScript } from "@/lib/live-views/live-view-runtime-helpers";
import type { AppLocale } from "@/i18n/config";
import type { LiveViewRuntimeSeed } from "@/lib/live-views/types";
import { extractLiveViewUserStyles } from "@/lib/live-views/live-view-user-styles";

/** Injected into srcDoc before stored HTML — seed data is not persisted inside html. */
export function buildLiveViewRuntimeStub(seed: LiveViewRuntimeSeed): string {
  const payload = JSON.stringify(seed).replace(/</g, "\\u003c");
  return `<script>
(function() {
  var pending = {};
  var CHANNEL = ${JSON.stringify("ostrata-live-view-bridge")};
  var seed = ${payload};
  var flatRecords = Array.isArray(seed.records) ? seed.records.slice() : [];
  var recordsBySchemaId = {};
  flatRecords.forEach(function(record) {
    if (!recordsBySchemaId[record.schemaId]) recordsBySchemaId[record.schemaId] = [];
    recordsBySchemaId[record.schemaId].push(record);
  });
  Object.keys(recordsBySchemaId).forEach(function(schemaId) {
    flatRecords[schemaId] = recordsBySchemaId[schemaId];
  });
  seed.records = flatRecords;
  seed.recordsBySchemaId = recordsBySchemaId;

  function recordsForSchema(schemaId) {
    return recordsBySchemaId[schemaId] || [];
  }

  function findRecord(recordId, schemaId) {
    return (recordsBySchemaId[schemaId] || []).find(function(r) { return r.id === recordId; }) || null;
  }

  function findSchemaBundleById(schemaId) {
    return (seed.schemas || []).find(function(s) { return s.schemaId === schemaId; }) || null;
  }

  function findStageFieldForSchema(schemaId) {
    var bundle = findSchemaBundleById(schemaId);
    var fields = (bundle && bundle.fields) || [];
    var preferred = ["stage", "status", "state", "phase", "type", "lifecycle_stage"];
    for (var i = 0; i < preferred.length; i++) {
      var match = fields.find(function(f) {
        return f.apiName === preferred[i] && f.selectOptions && f.selectOptions.length;
      });
      if (match) return match;
    }
    return fields.find(function(f) { return f.selectOptions && f.selectOptions.length; }) || null;
  }

  function normalizeStageToken(value) {
    return String(value || "")
      .trim()
      .toLowerCase()
      .normalize("NFD")
      .replace(/\\p{M}/gu, "")
      .replace(/[^a-z0-9]+/g, "_");
  }

  function sanitizeUpdateValues(schemaId, values) {
    if (!values || values.name == null || values.name === "") return values || {};
    var stageField = findStageFieldForSchema(schemaId);
    if (!stageField || !stageField.selectOptions) return values;
    var nameNorm = normalizeStageToken(values.name);
    var matchingOpt = stageField.selectOptions.find(function(opt) {
      return (
        normalizeStageToken(opt.label) === nameNorm ||
        normalizeStageToken(opt.apiName) === nameNorm
      );
    });
    if (!matchingOpt) return values;
    var next = Object.assign({}, values);
    delete next.name;
    if (next[stageField.apiName] == null || next[stageField.apiName] === "") {
      next[stageField.apiName] = matchingOpt.apiName;
    }
    return next;
  }

  function patchLocalRecord(recordId, schemaId, values) {
    var record = findRecord(recordId, schemaId);
    if (!record) return;
    record.customData = record.customData || {};
    Object.keys(values || {}).forEach(function(key) {
      if (key === "name") {
        record.name = values[key];
      } else {
        record.customData[key] = values[key];
      }
    });
  }

  function removeLocalRecord(recordId, schemaId) {
    var list = recordsBySchemaId[schemaId] || [];
    recordsBySchemaId[schemaId] = list.filter(function(r) { return r.id !== recordId; });
    seed.records = seed.records.filter(function(r) { return r.id !== recordId; });
  }

  function addLocalRecord(record) {
    if (!record || !record.schemaId) return;
    if (!recordsBySchemaId[record.schemaId]) recordsBySchemaId[record.schemaId] = [];
    recordsBySchemaId[record.schemaId].push(record);
    seed.records.push(record);
  }

  function notifyRecordsChanged(detail) {
    window.dispatchEvent(new CustomEvent("ostrata-records-changed", { detail: detail || {} }));
  }

  function post(type, body) {
    var requestId = "req_" + Math.random().toString(36).slice(2);
    return new Promise(function(resolve, reject) {
      pending[requestId] = { resolve: resolve, reject: reject };
      window.parent.postMessage(Object.assign({ channel: CHANNEL, requestId: requestId, type: type }, body), "*");
      setTimeout(function() {
        if (pending[requestId]) {
          delete pending[requestId];
          reject(new Error("Bridge timeout"));
        }
      }, 30000);
    });
  }

  window.addEventListener("message", function(event) {
    var msg = event.data;
    if (!msg || msg.channel !== CHANNEL || !msg.requestId) return;
    var slot = pending[msg.requestId];
    if (!slot) return;
    delete pending[msg.requestId];
    if (msg.ok) slot.resolve(msg.data);
    else slot.reject(new Error(msg.error || "Bridge error"));
  });

  function schemaPermissions(schemaId) {
    return (seed.permissions && seed.permissions[schemaId]) || null;
  }

  function canPerform(schemaId, action) {
    var perms = schemaPermissions(schemaId);
    if (!perms) return false;
    if (action === "create") return perms.canCreate === true;
    if (action === "update") return perms.canUpdate === true;
    if (action === "delete") return perms.canDelete === true;
    if (action === "view") return perms.canView === true;
    return false;
  }

  window.OSTRATA = {
    seed: seed,
    schema: seed.schemas,
    datasets: seed.datasets || {},
    permissions: seed.permissions || {},
    canCreateRecord: function(schemaId) { return canPerform(schemaId, "create"); },
    canUpdateRecord: function(schemaId) { return canPerform(schemaId, "update"); },
    canDeleteRecord: function(schemaId) { return canPerform(schemaId, "delete"); },
    canViewSchema: function(schemaId) { return canPerform(schemaId, "view"); },
    recordsForSchema: recordsForSchema,
    replaceSchemaRecords: function(schemaId, records) {
      var next = Array.isArray(records) ? records.slice() : [];
      recordsBySchemaId[schemaId] = next;
      var flat = [];
      Object.keys(recordsBySchemaId).forEach(function(id) {
        (recordsBySchemaId[id] || []).forEach(function(record) {
          flat.push(record);
        });
      });
      seed.records = flat;
      return next;
    },
    fetchRecords: function(spec) {
      return post("fetch_records", {
        schemaId: spec.schemaId,
        filters: spec.filters,
        limit: spec.limit
      });
    },
    fetchRelatedRecords: function(spec) {
      return post("fetch_related_records", {
        parentRecordId: spec.parentRecordId,
        parentSchemaId: spec.parentSchemaId,
        childSchemaId: spec.childSchemaId,
        fieldApiName: spec.fieldApiName,
        limit: spec.limit
      });
    },
    searchLookupRecords: function(spec) {
      return post("search_lookup_records", {
        targetSchemaId: spec.targetSchemaId,
        query: spec.query,
        limit: spec.limit,
        offset: spec.offset,
        fieldApiName: spec.fieldApiName
      }).then(function(data) {
        return data || { records: [], hasMore: false };
      });
    },
    updateRecord: function(spec) {
      var values = sanitizeUpdateValues(spec.schemaId, spec.values || {});
      return post("update_record", {
        recordId: spec.recordId,
        schemaId: spec.schemaId,
        values: values
      }).then(function(data) {
        patchLocalRecord(spec.recordId, spec.schemaId, values);
        notifyRecordsChanged({
          schemaId: spec.schemaId,
          recordId: spec.recordId,
          action: "update",
        });
        if (!spec.skipRefresh && window.OSTRATA.scheduleRefresh) {
          window.OSTRATA.scheduleRefresh(spec.schemaId);
        }
        return data;
      });
    },
    createRecord: function(spec) {
      return post("create_record", {
        schemaId: spec.schemaId,
        values: spec.values
      }).then(function(data) {
        if (data && data.recordId) {
          var customData = {};
          Object.keys(spec.values || {}).forEach(function(key) {
            if (key !== "name") customData[key] = spec.values[key];
          });
          addLocalRecord({
            id: data.recordId,
            name: data.name || spec.values.name || "New record",
            schemaId: spec.schemaId,
            schemaName: "",
            customData: customData,
            createdAt: new Date().toISOString(),
            updatedAt: new Date().toISOString(),
          });
          notifyRecordsChanged({ schemaId: spec.schemaId, recordId: data.recordId, action: "create" });
          if (window.OSTRATA.scheduleRefresh) {
            window.OSTRATA.scheduleRefresh(spec.schemaId);
          }
        }
        return data;
      });
    },
    deleteRecord: function(spec) {
      return post("delete_record", {
        recordId: spec.recordId,
        schemaId: spec.schemaId
      }).then(function(data) {
        removeLocalRecord(spec.recordId, spec.schemaId);
        notifyRecordsChanged({
          schemaId: spec.schemaId,
          recordId: spec.recordId,
          action: "delete",
        });
        if (window.OSTRATA.scheduleRefresh) {
          window.OSTRATA.scheduleRefresh(spec.schemaId);
        }
        return data;
      });
    },
    openRecord: function(spec) {
      window.parent.postMessage({
        channel: CHANNEL,
        type: "open_record",
        schemaId: spec.schemaId,
        recordId: spec.recordId
      }, "*");
    },
    composeEmail: function(spec) {
      window.parent.postMessage({
        channel: CHANNEL,
        type: "compose_email",
        contactId: spec.contactId,
        instructions: spec.instructions || undefined,
        sourceSchemaId: spec.sourceSchemaId || undefined,
        sourceRecordId: spec.sourceRecordId || undefined
      }, "*");
    },
    recordUrl: function(schemaId, recordId) {
      return "/dashboard/operations?schemaId=" + encodeURIComponent(schemaId) + "&recordId=" + encodeURIComponent(recordId);
    }
  };
})();
</script>`;
}

/** Runs after page HTML — reports iframe content height to parent. */
function buildLiveViewResizeScript(): string {
  const channel = JSON.stringify("ostrata-live-view-bridge");
  return `<script>
(function() {
  var CHANNEL = ${channel};
  var parentViewportHeight = 0;

  function reportLiveViewHeight() {
    var body = document.body;
    if (!body) return;
    var viewportFloor = Math.max(
      window.innerHeight || 0,
      document.documentElement.clientHeight || 0,
      parentViewportHeight || 0
    );
    var height = Math.ceil(Math.max(
      body.scrollHeight || 0,
      body.offsetHeight || 0,
      document.documentElement.scrollHeight || 0,
      viewportFloor
    ));
    if (height > 0) {
      window.parent.postMessage({ channel: CHANNEL, type: "live_view_resize", height: height }, "*");
    }
  }

  window.addEventListener("message", function(event) {
    var msg = event.data;
    if (!msg || msg.channel !== CHANNEL) return;
    if (msg.type === "live_view_viewport_sync" && typeof msg.viewportHeight === "number") {
      parentViewportHeight = Math.max(0, Math.ceil(msg.viewportHeight));
      reportLiveViewHeight();
    }
  });
  if (typeof ResizeObserver !== "undefined" && document.body) {
    new ResizeObserver(reportLiveViewHeight).observe(document.body);
  }
  if (typeof MutationObserver !== "undefined" && document.body) {
    new MutationObserver(reportLiveViewHeight).observe(document.body, {
      childList: true,
      subtree: true,
      attributes: true
    });
  }
  window.addEventListener("load", reportLiveViewHeight);
  reportLiveViewHeight();
  setTimeout(reportLiveViewHeight, 0);
  setTimeout(reportLiveViewHeight, 150);
  setTimeout(reportLiveViewHeight, 600);

  function bindWheelPassthrough() {
    document.addEventListener("wheel", function(event) {
      if (event.target && event.target.closest) {
        var nested = event.target.closest(
          ".ostrata-record-sidebar__body, .ostrata-modal-body, .ostrata-modal-panel"
        );
        if (nested && nested.scrollHeight > nested.clientHeight + 1) {
          return;
        }
      }
      var root = document.scrollingElement || document.documentElement;
      if (root && root.scrollHeight > root.clientHeight + 2) {
        return;
      }
      try {
        window.parent.postMessage({
          channel: CHANNEL,
          type: "live_view_scroll_pass",
          deltaY: event.deltaY
        }, "*");
        event.preventDefault();
      } catch (err) {
        /* ignore */
      }
    }, { passive: false });
  }
  bindWheelPassthrough();
})();
</script>`;
}

export function wrapLiveViewSrcDoc(
  rawStoredHtml: string,
  seed: LiveViewRuntimeSeed,
  options?: { theme?: LiveViewTheme; locale?: AppLocale; skipExternalFontLink?: boolean },
): string {
  const theme = options?.theme === "light" ? "light" : "dark";
  const locale = options?.locale ?? seed.uiLocale ?? "en";
  const seedWithLocale: LiveViewRuntimeSeed = {
    ...seed,
    uiLocale: locale,
  };
  const stripped = stripExternalScriptTags(rawStoredHtml);
  const relocated = relocateStoredInlineScripts(stripped);
  const storedHtml = finalizeLiveViewDataBindings(relocated.html);
  const deferredUserScripts = relocated.deferredScripts;
  const stub = buildLiveViewRuntimeStub(seedWithLocale);
  const baseStyles = buildLiveViewBaseStyleBlock({
    skipExternalFontLink: options?.skipExternalFontLink,
  });
  const dataRuntime = buildLiveViewDataRuntimeScript();
  const feedbackRuntime = buildLiveViewFeedbackRuntimeScript();
  const fieldEditorRuntime = buildLiveViewFieldEditorRuntimeScript();
  const modalRuntime = buildLiveViewModalRuntimeScript();
  const charts = buildLiveViewChartRuntimeScript();
  const helpers = buildLiveViewRuntimeHelpersScript();
  const interactions = buildLiveViewRecordInteractionsScript();
  const refresh = buildLiveViewRefreshRuntimeScript();
  const actionBindings = buildLiveViewActionBindingsScript();
  const kanban = buildLiveViewKanbanScript();
  const interactionGuard = buildLiveViewInteractionGuardScript();
  const elementPicker = buildLiveViewElementPickerScript();
  const relatedRecords = buildLiveViewRelatedRecordsRuntimeScript();
  const analytics = buildLiveViewAnalyticsRuntimeScript();
  const boot = buildLiveViewBootRuntimeScript();
  const resize = buildLiveViewResizeScript();
  let html = applyLiveViewThemeToHtml(storedHtml, theme);
  html = applyLiveViewLocaleToHtml(html, locale);
  const extracted = extractLiveViewUserStyles(html);
  html = extracted.html;

  if (html.includes("</head>")) {
    html = html.replace("</head>", `${baseStyles}${stub}${extracted.userStyles}</head>`);
  } else if (html.includes("<body")) {
    html = html.replace(
      /<body([^>]*)>/i,
      `<body$1>${baseStyles}${stub}${extracted.userStyles}`,
    );
  } else {
    html = `${baseStyles}${stub}${extracted.userStyles}${html}`;
  }

  if (html.includes("</body>")) {
    return html.replace("</body>", `${dataRuntime}${feedbackRuntime}${fieldEditorRuntime}${modalRuntime}${charts}${analytics}${helpers}${interactions}${refresh}${actionBindings}${kanban}${relatedRecords}${elementPicker}${deferredUserScripts}${boot}${interactionGuard}${resize}</body>`);
  }
  return `${html}${dataRuntime}${feedbackRuntime}${fieldEditorRuntime}${modalRuntime}${charts}${analytics}${helpers}${interactions}${refresh}${actionBindings}${kanban}${relatedRecords}${elementPicker}${deferredUserScripts}${boot}${interactionGuard}${resize}`;
}
