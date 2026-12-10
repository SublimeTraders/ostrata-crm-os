/** Declarative record actions — event delegation survives dynamic re-renders. */
export function buildLiveViewActionBindingsScript(): string {
  return `<script>
(function() {
  function resolveSchemaId(el) {
    var schemaId = el.getAttribute("data-schema-id");
    if (schemaId) return schemaId;
    var parent = el.closest("[data-schema-id]");
    return parent ? parent.getAttribute("data-schema-id") : null;
  }

  function resolveRecordId(el) {
    var direct = el.getAttribute("data-record-id") || el.getAttribute("data-id");
    if (direct) return direct;
    var parent = el.closest("[data-record-id], [data-id]");
    return parent ? (parent.getAttribute("data-record-id") || parent.getAttribute("data-id")) : null;
  }

  function parseFieldApis(el) {
    return (
      el.getAttribute("data-create-fields") ||
      el.getAttribute("data-detail-fields") ||
      el.getAttribute("data-edit-fields") ||
      ""
    )
      .split(",")
      .map(function(s) { return s.trim(); })
      .filter(Boolean);
  }

  function resolveSchemaIdWithApi(el) {
    var schemaId = resolveSchemaId(el);
    if (schemaId) return schemaId;
    var schemaApi = el.getAttribute("data-schema");
    if (schemaApi && window.OSTRATA.schemaIdFor) {
      return window.OSTRATA.schemaIdFor(schemaApi);
    }
    return null;
  }

  function inferSingleSchemaId(el) {
    var schemaId = resolveSchemaIdWithApi(el);
    if (schemaId) return schemaId;
    var schemas = (window.OSTRATA.seed && window.OSTRATA.seed.schemas) || [];
    if (schemas.length === 1) return schemas[0].schemaId;
    return null;
  }

  function requirePermission(action, schemaId) {
    if (window.OSTRATA.requirePermission) {
      return window.OSTRATA.requirePermission(action, schemaId);
    }
    return true;
  }

  function resolveRecordLabel(schemaId, recordId, el) {
    var label = el.getAttribute("data-record-label") || el.getAttribute("data-label") || "";
    if (label) return label;
    if (!recordId || !schemaId || !window.OSTRATA.recordsForSchema) return "";
    var record = (window.OSTRATA.recordsForSchema(schemaId) || []).find(function(r) {
      return r.id === recordId;
    });
    return record && record.name ? record.name : "";
  }

  function markPermissionDeniedButton(el, action, schemaId) {
    if (!el || !schemaId) return;
    el.classList.add("ostrata-btn--permission-denied");
    el.setAttribute("data-permission-action", action);
    el.setAttribute("data-permission-schema-id", schemaId);
    if (window.OSTRATA.permissionDeniedMessage) {
      el.title = window.OSTRATA.permissionDeniedMessage(action, schemaId);
    }
  }

  function handleDelegatedClick(event) {
    var target = event.target;
    if (!target || !target.closest) return;

    var permissionDeniedEl = target.closest("[data-permission-action]");
    if (permissionDeniedEl) {
      event.preventDefault();
      event.stopPropagation();
      var deniedAction = permissionDeniedEl.getAttribute("data-permission-action");
      var deniedSchemaId = permissionDeniedEl.getAttribute("data-permission-schema-id");
      if (deniedAction && deniedSchemaId && window.OSTRATA.showPermissionDenied) {
        window.OSTRATA.showPermissionDenied(deniedAction, deniedSchemaId);
      }
      return;
    }

    var createEl = target.closest("[data-create-record]");
    if (createEl) {
      event.preventDefault();
      event.stopPropagation();
      if (window.OSTRATA.suppressLlmRecordSidebars) {
        window.OSTRATA.suppressLlmRecordSidebars();
      }
      var createSchemaId = resolveSchemaIdWithApi(createEl);
      if (!createSchemaId || !window.OSTRATA.openRecordCreator) return;
      if (!requirePermission("create", createSchemaId)) return;
      var createFields = parseFieldApis(createEl);
      window.OSTRATA.openRecordCreator({
        schemaId: createSchemaId,
        fieldApis: createFields.length ? createFields : undefined,
        title: createEl.getAttribute("data-create-title") || undefined,
        saveLabel: createEl.getAttribute("data-create-label") || undefined,
      });
      return;
    }

    var deleteEl = target.closest("[data-delete-record]");
    if (deleteEl) {
      event.preventDefault();
      event.stopPropagation();
      var deleteRecordId = resolveRecordId(deleteEl);
      var deleteSchemaId = resolveSchemaIdWithApi(deleteEl);
      if (!deleteRecordId || !deleteSchemaId || !window.OSTRATA.deleteRecordWithConfirm) return;
      if (!requirePermission("delete", deleteSchemaId)) return;
      window.OSTRATA.deleteRecordWithConfirm({
        recordId: deleteRecordId,
        schemaId: deleteSchemaId,
        recordLabel: resolveRecordLabel(deleteSchemaId, deleteRecordId, deleteEl) || undefined,
      });
      return;
    }

    var editEl = target.closest("[data-edit-record]");
    if (editEl) {
      event.preventDefault();
      event.stopPropagation();
      if (window.OSTRATA.suppressLlmRecordSidebars) {
        window.OSTRATA.suppressLlmRecordSidebars();
      }
      var editRecordId = resolveRecordId(editEl);
      var editSchemaId = resolveSchemaIdWithApi(editEl);
      if (!editRecordId || !editSchemaId || !window.OSTRATA.openRecordEditor) return;
      if (!requirePermission("update", editSchemaId)) return;
      var editFields = parseFieldApis(editEl);
      window.OSTRATA.openRecordEditor({
        recordId: editRecordId,
        schemaId: editSchemaId,
        fieldApis: editFields.length ? editFields : undefined,
      });
      return;
    }

    var detailEl = target.closest("[data-detail-record], [data-view-record]");
    if (detailEl) {
      event.preventDefault();
      event.stopPropagation();
      var detailRecordId = resolveRecordId(detailEl);
      var detailSchemaId = resolveSchemaIdWithApi(detailEl);
      if (!detailRecordId || !detailSchemaId || !window.OSTRATA.openRecordDetail) return;
      if (!requirePermission("view", detailSchemaId)) return;
      var detailFields = parseFieldApis(detailEl);
      window.OSTRATA.openRecordDetail({
        recordId: detailRecordId,
        schemaId: detailSchemaId,
        fieldApis: detailFields.length ? detailFields : undefined,
      });
      return;
    }

    var openEl = target.closest("[data-open-record]");
    if (openEl) {
      event.preventDefault();
      event.stopPropagation();
      var openRecordId = resolveRecordId(openEl);
      var openSchemaId = resolveSchemaIdWithApi(openEl);
      if (!openRecordId || !openSchemaId || !window.OSTRATA.openRecord) return;
      if (!requirePermission("view", openSchemaId)) return;
      window.OSTRATA.openRecord({ recordId: openRecordId, schemaId: openSchemaId });
      return;
    }

    var composeEl = target.closest("[data-compose-email]");
    if (composeEl) {
      event.preventDefault();
      event.stopPropagation();
      var composeContactId =
        composeEl.getAttribute("data-contact-id") ||
        composeEl.getAttribute("data-record-id") ||
        resolveRecordId(composeEl);
      if (!composeContactId || !window.OSTRATA.composeEmail) return;
      var composeSchemaId = resolveSchemaIdWithApi(composeEl);
      var composeRecordId = resolveRecordId(composeEl);
      window.OSTRATA.composeEmail({
        contactId: composeContactId,
        instructions: composeEl.getAttribute("data-compose-instructions") || undefined,
        sourceSchemaId: composeSchemaId || undefined,
        sourceRecordId: composeRecordId || undefined,
      });
      return;
    }

    var exportEl = target.closest("[data-export-csv]");
    if (exportEl) {
      event.preventDefault();
      event.stopPropagation();
      if (!window.OSTRATA.exportRecordsCsv) {
        if (window.OSTRATA.showToast) {
          window.OSTRATA.showToast(
            (window.OSTRATA.seed && window.OSTRATA.seed.uiLocale) === "fr"
              ? "Export indisponible — actualisez la vue."
              : "Export unavailable — refresh the view.",
            "danger",
          );
        }
        return;
      }
      var exportSchemaId = resolveSchemaIdWithApi(exportEl) || inferSingleSchemaId(exportEl);
      if (!exportSchemaId) {
        if (window.OSTRATA.showToast) {
          window.OSTRATA.showToast(
            (window.OSTRATA.seed && window.OSTRATA.seed.uiLocale) === "fr"
              ? "Impossible d'exporter — schéma introuvable."
              : "Could not export — schema not found.",
            "danger",
          );
        }
        return;
      }
      var exportFields = (
        exportEl.getAttribute("data-export-fields") || ""
      )
        .split(",")
        .map(function(s) { return s.trim(); })
        .filter(Boolean);
      window.OSTRATA.exportRecordsCsv({
        schemaId: exportSchemaId,
        filename: exportEl.getAttribute("data-export-filename") || undefined,
        fieldApis: exportFields.length ? exportFields : undefined,
      });
      return;
    }

    var rowEl = target.closest("[data-row-record]");
    if (
      rowEl &&
      !target.closest(
        "a, button, input, select, textarea, [data-edit-record], [data-detail-record], [data-create-record], [data-delete-record]",
      )
    ) {
      var rowRecordId = resolveRecordId(rowEl);
      var rowSchemaId = resolveSchemaIdWithApi(rowEl);
      if (!rowRecordId || !rowSchemaId) return;
      var mode = (rowEl.getAttribute("data-row-action") || "edit").toLowerCase();
      var rowFields = parseFieldApis(rowEl);
      if (mode === "detail" && window.OSTRATA.openRecordDetail) {
        if (!requirePermission("view", rowSchemaId)) return;
        window.OSTRATA.openRecordDetail({
          recordId: rowRecordId,
          schemaId: rowSchemaId,
          fieldApis: rowFields.length ? rowFields : undefined,
        });
      } else if (window.OSTRATA.openRecordEditor) {
        if (!requirePermission("update", rowSchemaId)) return;
        window.OSTRATA.openRecordEditor({
          recordId: rowRecordId,
          schemaId: rowSchemaId,
          fieldApis: rowFields.length ? rowFields : undefined,
        });
      }
    }
  }

  window.OSTRATA.bindRecordActions = function(root) {
    void root;
  };

  window.OSTRATA.schemaIdFor = function(nameOrApi) {
    var needle = String(nameOrApi || "").trim().toLowerCase();
    if (!needle) return null;
    var schemas = (window.OSTRATA.seed && window.OSTRATA.seed.schemas) || [];
    var match = schemas.find(function(s) {
      return (
        (s.schemaId && s.schemaId.toLowerCase() === needle) ||
        (s.apiName && s.apiName.toLowerCase() === needle) ||
        (s.schemaName && s.schemaName.toLowerCase() === needle)
      );
    });
    return match ? match.schemaId : null;
  };

  function wireLikelyCreateButtons() {
    var pattern = /\\b(create new|add new|new (deal|record|contact|company|lead|opportunity|case|event)|nouveau|nouvelle|créer|creer|ajouter)\\b/i;
    document.querySelectorAll("button, [role=\\"button\\"], a").forEach(function(el) {
      if (
        el.hasAttribute("data-create-record") ||
        el.hasAttribute("data-edit-record") ||
        el.hasAttribute("data-delete-record")
      ) {
        return;
      }
      var text = (el.textContent || "").trim();
      if (!pattern.test(text)) return;
      var schemaId = inferSingleSchemaId(el);
      if (!schemaId) return;
      if (el.getAttribute("onclick")) {
        el.removeAttribute("onclick");
      }
      el.setAttribute("data-create-record", "");
      if (!el.getAttribute("data-schema-id")) {
        el.setAttribute("data-schema-id", schemaId);
      }
    });
  }

  function wireLikelyEditButtons() {
    var pattern = /\\b(edit|modifier|éditer|editer)\\b/i;
    document.querySelectorAll("button, [role=\\"button\\"], a").forEach(function(el) {
      if (
        el.hasAttribute("data-create-record") ||
        el.hasAttribute("data-edit-record") ||
        el.hasAttribute("data-delete-record")
      ) {
        return;
      }
      var text = (el.textContent || "").trim();
      if (!pattern.test(text)) return;
      var recordId = resolveRecordId(el);
      var schemaId = resolveSchemaIdWithApi(el);
      if (!recordId || !schemaId) return;
      if (el.getAttribute("onclick")) {
        el.removeAttribute("onclick");
      }
      el.setAttribute("data-edit-record", "");
      if (!el.getAttribute("data-record-id")) el.setAttribute("data-record-id", recordId);
      if (!el.getAttribute("data-schema-id")) el.setAttribute("data-schema-id", schemaId);
    });
  }

  function wireLikelyExportButtons() {
    var pattern =
      /export|exporter|t[ée]l[ée]charger|download|\\bcsv\\b/i;
    document.querySelectorAll("button, [role=\\"button\\"], a").forEach(function(el) {
      if (el.hasAttribute("data-export-csv")) return;
      if (
        el.hasAttribute("data-create-record") ||
        el.hasAttribute("data-edit-record") ||
        el.hasAttribute("data-delete-record")
      ) {
        return;
      }
      var text = (el.textContent || "").trim();
      if (!pattern.test(text)) return;
      // Avoid wiring unrelated "download" icons without CSV/export context.
      if (
        !/export|exporter|csv/i.test(text) &&
        !/csv/i.test(el.getAttribute("aria-label") || "")
      ) {
        return;
      }
      var schemaId = inferSingleSchemaId(el);
      if (!schemaId) {
        // Multi-schema views: try schema from nearest list/table.
        var host = el.closest("[data-schema-id], [data-record-list], [data-schema]");
        if (host) schemaId = resolveSchemaIdWithApi(host) || inferSingleSchemaId(host);
      }
      if (!schemaId) return;
      if (el.getAttribute("onclick")) {
        el.removeAttribute("onclick");
      }
      if (el.tagName === "A") {
        el.setAttribute("href", "#");
        el.removeAttribute("download");
      }
      el.setAttribute("data-export-csv", "");
      if (!el.getAttribute("data-schema-id")) {
        el.setAttribute("data-schema-id", schemaId);
      }
    });
  }

  function wireLikelyDeleteButtons() {
    var pattern = /^\\s*(delete|remove)\\b/i;
    document.querySelectorAll("button, [role=\\"button\\"], a").forEach(function(el) {
      if (
        el.hasAttribute("data-delete-record") ||
        el.hasAttribute("data-create-record") ||
        el.hasAttribute("data-edit-record")
      ) {
        return;
      }
      if (el.getAttribute("onclick")) return;
      var text = (el.textContent || "").trim();
      if (!pattern.test(text)) return;
      var recordId = resolveRecordId(el);
      var schemaId = resolveSchemaIdWithApi(el);
      if (!recordId || !schemaId) return;
      el.setAttribute("data-delete-record", "");
      if (!el.getAttribute("data-record-id")) el.setAttribute("data-record-id", recordId);
      if (!el.getAttribute("data-schema-id")) el.setAttribute("data-schema-id", schemaId);
    });
  }

  function hasPermission(action, schemaId) {
    if (!schemaId) return false;
    if (action === "create") return window.OSTRATA.canCreateRecord(schemaId);
    if (action === "update") return window.OSTRATA.canUpdateRecord(schemaId);
    if (action === "delete") return window.OSTRATA.canDeleteRecord(schemaId);
    if (action === "view") return window.OSTRATA.canViewSchema(schemaId);
    return false;
  }

  function applyActionButtonPermissions(selector, action, resolveSchema) {
    document.querySelectorAll(selector).forEach(function(el) {
      var schemaId = resolveSchema(el);
      if (!schemaId) return;
      if (hasPermission(action, schemaId)) {
        el.classList.remove("ostrata-btn--permission-denied");
        el.removeAttribute("data-permission-action");
        el.removeAttribute("data-permission-schema-id");
        el.removeAttribute("title");
        return;
      }
      markPermissionDeniedButton(el, action, schemaId);
    });
  }

  function applyRecordActionPermissions() {
    applyActionButtonPermissions("[data-create-record]", "create", resolveSchemaIdWithApi);
    applyActionButtonPermissions("[data-delete-record]", "delete", resolveSchemaIdWithApi);
    applyActionButtonPermissions("[data-edit-record]", "update", resolveSchemaIdWithApi);
  }

  document.addEventListener("click", handleDelegatedClick, true);

  function initRecordActions() {
    wireLikelyCreateButtons();
    wireLikelyEditButtons();
    wireLikelyDeleteButtons();
    wireLikelyExportButtons();
    applyRecordActionPermissions();
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", initRecordActions);
  } else {
    initRecordActions();
  }
  window.addEventListener("ostrata-view-refreshed", initRecordActions);
})();
</script>`;
}
