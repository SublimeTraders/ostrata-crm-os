/** Record CRUD helpers + widget refresh after mutations — injected into live view iframes. */
export function buildLiveViewRecordInteractionsScript(): string {
  return `<script>
(function() {
  function findSchemaBundle(schemaId) {
    var schemas = (window.OSTRATA.seed && window.OSTRATA.seed.schemas) || [];
    return schemas.find(function(s) { return s.schemaId === schemaId; }) || null;
  }

  function fieldDef(schemaBundle, apiName) {
    if (apiName === "name") return { apiName: "name", name: "Name", type: "text" };
    if (apiName === "createdAt" || apiName === "updatedAt") return null;
    return ((schemaBundle && schemaBundle.fields) || []).find(function(f) { return f.apiName === apiName; }) || null;
  }

  function isEditableField(field) {
    if (window.OSTRATA.isReadOnlyField) return !window.OSTRATA.isReadOnlyField(field);
    if (!field) return false;
    if (field.apiName === "createdAt" || field.apiName === "updatedAt") return false;
    return field.type !== "auto_number";
  }

  function rawFieldValue(record, apiName) {
    if (apiName === "name") return record.name || "";
    if (apiName === "createdAt") return record.createdAt || "";
    if (apiName === "updatedAt") return record.updatedAt || "";
    return (record.customData && record.customData[apiName]) || "";
  }

  function notifyRecordsChanged(detail) {
    window.dispatchEvent(new CustomEvent("ostrata-records-changed", { detail: detail || {} }));
  }

  window.OSTRATA.saveField = function(spec) {
    var values = {};
    values[spec.fieldApi] = spec.value;
    if (spec.fieldApi === "name") {
      values.name = spec.value;
    }
    return window.OSTRATA.updateRecord({
      recordId: spec.recordId,
      schemaId: spec.schemaId,
      values: values,
    });
  };

  window.OSTRATA.refreshRecordWidgets = function(schemaId) {
    document.querySelectorAll("[data-record-list]").forEach(function(el) {
      if (schemaId && el.getAttribute("data-schema-id") !== schemaId) return;
      delete el.dataset.recordListRendered;
      if (window.OSTRATA.renderRecordList) {
        window.OSTRATA.renderRecordList(el, el.getAttribute("data-schema-id"), {
          schemaApi: el.getAttribute("data-schema"),
          fields: el.getAttribute("data-fields"),
          editable: el.getAttribute("data-editable") === "true",
        });
      }
    });

    document.querySelectorAll("[data-kanban]").forEach(function(el) {
      if (schemaId && el.getAttribute("data-schema-id") !== schemaId) return;
      if (el.dataset.kanbanRendered !== "1" && el.children.length > 0) return;
      el.dataset.kanbanRendered = "0";
      if (window.OSTRATA.renderKanban && el.children.length === 0) {
        window.OSTRATA.renderKanban(el, el.getAttribute("data-schema-id"), {
          schemaApi: el.getAttribute("data-schema"),
          stageField: el.getAttribute("data-stage-field"),
          stages: el.getAttribute("data-stages"),
        });
      }
    });

    document.querySelectorAll("[data-key]").forEach(function(el) {
      var key = el.getAttribute("data-key") || "";
      if (!key) return;
      if (schemaId) {
        var bundle = findSchemaBundle(schemaId);
        var prefix = bundle && bundle.apiName
          ? bundle.apiName.replace(/[^a-z0-9]+/gi, "_").toLowerCase()
          : "";
        if (prefix && key.indexOf(prefix) < 0) return;
      }
      if (window.OSTRATA.renderDataset) {
        var chartKind = el.getAttribute("data-chart") || undefined;
        window.OSTRATA.renderDataset(el, key, chartKind);
      }
    });
  };

  function commitInlineEditor(editor, record, schemaId, control) {
    if (!editor || !editor.collectValues) return;
    var values = editor.collectValues();
    if (!Object.keys(values).length) return;
    if (control) control.disabled = true;
    window.OSTRATA.updateRecord({
      recordId: record.id,
      schemaId: schemaId,
      values: values,
      skipRefresh: true,
    }).catch(function(err) {
      if (control && window.OSTRATA.showInlineControlError) {
        window.OSTRATA.showInlineControlError(control, err && err.message ? err.message : "Could not save");
      } else if (window.OSTRATA.showToast) {
        window.OSTRATA.showToast(err && err.message ? err.message : "Could not save", "danger");
      }
    }).finally(function() {
      if (control) control.disabled = false;
    });
  }

  window.OSTRATA.buildInlineEditor = function(spec) {
    var schemaBundle = findSchemaBundle(spec.schemaId);
    var field = fieldDef(schemaBundle, spec.fieldApi);
    var record = spec.record;
    var td = document.createElement("td");
    td.className = "ostrata-table__cell";

    if (!field || !isEditableField(field)) {
      td.textContent = spec.displayValue || "—";
      if (spec.displayValue) td.title = spec.displayValue;
      return td;
    }

    if ((field.type === "lookup" || field.type === "address" || field.type === "text_long") && window.OSTRATA.openRecordEditor) {
      var editLink = document.createElement("button");
      editLink.type = "button";
      editLink.className = "ostrata-record-link";
      editLink.textContent = spec.displayValue && spec.displayValue !== "—" ? spec.displayValue : "Edit";
      if (spec.displayValue && spec.displayValue !== "—") editLink.title = spec.displayValue;
      editLink.addEventListener("click", function(e) {
        e.stopPropagation();
        window.OSTRATA.openRecordEditor({
          recordId: record.id,
          schemaId: spec.schemaId,
          fieldApis: [field.apiName],
        });
      });
      td.appendChild(editLink);
      return td;
    }

    if (!window.OSTRATA.createEditorField) {
      td.textContent = spec.displayValue || "—";
      return td;
    }

    var editor = window.OSTRATA.createEditorField({
      field: field,
      record: record,
      schemaId: spec.schemaId,
      inline: true,
    });
    td.appendChild(editor.row);
    var control = editor.focusTarget;
    if (!control) return td;

    if (control.tagName === "SELECT") {
      control.addEventListener("change", function() {
        commitInlineEditor(editor, record, spec.schemaId, control);
      });
      return td;
    }

    if (control.type === "checkbox") {
      control.addEventListener("change", function() {
        commitInlineEditor(editor, record, spec.schemaId, control);
      });
      return td;
    }

    var commit = function() {
      commitInlineEditor(editor, record, spec.schemaId, control);
    };
    control.addEventListener("blur", commit);
    control.addEventListener("keydown", function(e) {
      if (e.key === "Enter") {
        e.preventDefault();
        control.blur();
      }
    });
    return td;
  };

  window.addEventListener("ostrata-records-changed", function(event) {
    var schemaId = event.detail && event.detail.schemaId;
    if (event.detail && event.detail.refreshed) return;
    window.OSTRATA.refreshRecordWidgets(schemaId);
  });
})();
</script>`;
}
