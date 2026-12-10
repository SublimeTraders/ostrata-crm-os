/** Reliable record detail/edit panel — left sidebar on document.body. */
export function buildLiveViewModalRuntimeScript(): string {
  return `<script>
(function() {
  function uiLocale() {
    var seed = window.OSTRATA && window.OSTRATA.seed;
    if (seed && seed.uiLocale) return seed.uiLocale;
    var lang = (document.documentElement.lang || "").toLowerCase();
    return lang.indexOf("fr") === 0 ? "fr" : "en";
  }

  function uiLabel(key) {
    var fr = uiLocale() === "fr";
    if (key === "cancel") return fr ? "Annuler" : "Cancel";
    if (key === "save") return fr ? "Enregistrer" : "Save";
    if (key === "create") return fr ? "Créer" : "Create";
    if (key === "close") return fr ? "Fermer" : "Close";
    if (key === "edit") return fr ? "Modifier" : "Edit";
    return key;
  }

  function findSchemaBundle(schemaId) {
    var schemas = (window.OSTRATA.seed && window.OSTRATA.seed.schemas) || [];
    return schemas.find(function(s) { return s.schemaId === schemaId; }) || null;
  }

  function findRecord(recordId, schemaId) {
    return (window.OSTRATA.recordsForSchema(schemaId) || []).find(function(r) {
      return r.id === recordId;
    }) || null;
  }

  function fieldDef(schemaBundle, apiName) {
    var fr = uiLocale() === "fr";
    if (apiName === "name") return { apiName: "name", name: fr ? "Nom" : "Name", type: "text" };
    if (apiName === "createdAt") return { apiName: "createdAt", name: fr ? "Créé le" : "Created", type: "date" };
    if (apiName === "updatedAt") return { apiName: "updatedAt", name: fr ? "Modifié le" : "Updated", type: "date" };
    return ((schemaBundle && schemaBundle.fields) || []).find(function(f) {
      return f.apiName === apiName;
    }) || null;
  }

  function isReadOnlyField(field) {
    if (window.OSTRATA.isReadOnlyField) return window.OSTRATA.isReadOnlyField(field);
    if (!field) return true;
    if (field.apiName === "createdAt" || field.apiName === "updatedAt") return true;
    return field.type === "auto_number";
  }

  function rawFieldValue(record, apiName) {
    if (apiName === "name") return record.name || "";
    if (apiName === "createdAt") return record.createdAt || "";
    if (apiName === "updatedAt") return record.updatedAt || "";
    return (record.customData && record.customData[apiName]) || "";
  }

  function isEmailField(field, apiName) {
    if (!field) return /email/i.test(apiName);
    return field.type === "email" || /email/i.test(field.apiName) || /email/i.test(field.name || "");
  }

  var PANEL_CLOSE_MS = 280;
  var scrimWheelHandler = null;

  function bindScrimScrollPassthrough(scrim) {
    if (!scrim) return;
    if (scrimWheelHandler) {
      scrim.removeEventListener("wheel", scrimWheelHandler);
    }
    scrimWheelHandler = function(event) {
      if (event.target && event.target.closest && event.target.closest(".ostrata-record-sidebar")) {
        return;
      }
      var deltaY = event.deltaY;
      var root = document.scrollingElement || document.documentElement;
      if (root && root.scrollHeight > root.clientHeight + 1) {
        root.scrollTop += deltaY;
        event.preventDefault();
        return;
      }
      try {
        window.parent.postMessage({
          channel: "ostrata-live-view-bridge",
          type: "live_view_scroll_pass",
          deltaY: deltaY,
        }, "*");
        event.preventDefault();
      } catch (err) {
        /* ignore */
      }
    };
    scrim.addEventListener("wheel", scrimWheelHandler, { passive: false });
  }

  function unbindScrimScrollPassthrough(scrim) {
    if (!scrim || !scrimWheelHandler) return;
    scrim.removeEventListener("wheel", scrimWheelHandler);
    scrimWheelHandler = null;
  }

  function appendPanelActions(footer, actions) {
    var buttons = [];
    (actions || []).forEach(function(action) {
      if (!action) return;
      var btn = document.createElement("button");
      btn.type = "button";
      btn.className = action.className || "ostrata-btn";
      btn.textContent = action.label || "";
      if (action.ariaLabel) btn.setAttribute("aria-label", action.ariaLabel);
      if (action.onClick) btn.addEventListener("click", action.onClick);
      footer.appendChild(btn);
      buttons.push(btn);
    });
    return buttons;
  }

  function anchorPanelOverlay(overlay) {
    if (window.OSTRATA.anchorOverlayToVisibleSlice) {
      window.OSTRATA.anchorOverlayToVisibleSlice(overlay);
      return;
    }
    overlay.style.position = "fixed";
    overlay.style.top = "0";
    overlay.style.left = "0";
    overlay.style.right = "0";
    overlay.style.bottom = "0";
    overlay.style.width = "auto";
    overlay.style.height = "auto";
    overlay.style.zIndex = "100000";
  }

  function removePanelOverlay(overlay) {
    if (overlay) {
      var scrim = overlay.querySelector(".ostrata-record-panel-scrim");
      unbindScrimScrollPassthrough(scrim);
      if (overlay.parentNode) {
        overlay.parentNode.removeChild(overlay);
      }
    }
    releaseOverlayViewport();
    document.removeEventListener("keydown", onEscapeClose);
  }

  function closeActiveModalImmediate() {
    var existing = document.querySelector(".ostrata-record-panel-overlay");
    if (existing) {
      removePanelOverlay(existing);
      return;
    }
    var legacy = document.querySelector(".ostrata-record-modal");
    if (legacy && legacy.parentNode) legacy.parentNode.removeChild(legacy);
    releaseOverlayViewport();
    document.removeEventListener("keydown", onEscapeClose);
  }

  function closeActiveModal() {
    var existing = document.querySelector(".ostrata-record-panel-overlay");
    if (!existing) {
      closeActiveModalImmediate();
      return;
    }
    if (!existing.classList.contains("ostrata-record-panel-overlay--open")) {
      removePanelOverlay(existing);
      return;
    }
    existing.classList.remove("ostrata-record-panel-overlay--open");
    var finalized = false;
    function finalize() {
      if (finalized) return;
      finalized = true;
      removePanelOverlay(existing);
    }
    var panel = existing.querySelector(".ostrata-record-sidebar");
    if (panel) {
      panel.addEventListener(
        "transitionend",
        function(event) {
          if (event.propertyName === "transform") finalize();
        },
        { once: true },
      );
    }
    setTimeout(finalize, PANEL_CLOSE_MS + 50);
  }

  function onEscapeClose(event) {
    if (event.key === "Escape") closeActiveModal();
  }

  function openRecordPanelOverlay(overlay) {
    requestAnimationFrame(function() {
      requestAnimationFrame(function() {
        overlay.classList.add("ostrata-record-panel-overlay--open");
        if (window.OSTRATA.resyncLiveViewOverlays) {
          window.OSTRATA.resyncLiveViewOverlays();
        }
      });
    });
  }

  function mountRecordPanelShell(titleText) {
    closeActiveModalImmediate();
    var overlay = document.createElement("div");
    overlay.className = "ostrata-record-panel-overlay ostrata-record-modal";

    var panel = document.createElement("aside");
    panel.className = "ostrata-record-sidebar ostrata-modal-panel ostrata-card";
    panel.setAttribute("role", "dialog");
    panel.setAttribute("aria-modal", "true");

    var scrim = document.createElement("div");
    scrim.className = "ostrata-record-panel-scrim";
    scrim.setAttribute("aria-hidden", "true");
    scrim.addEventListener("click", closeActiveModal);
    bindScrimScrollPassthrough(scrim);

    var header = document.createElement("div");
    header.className = "ostrata-record-sidebar__header ostrata-modal-header";
    var title = document.createElement("h2");
    title.className = "t-title ostrata-modal-title";
    title.textContent = titleText || "Record";
    title.title = titleText || "Record";
    var closeBtn = document.createElement("button");
    closeBtn.type = "button";
    closeBtn.className = "ostrata-btn ostrata-btn--ghost ostrata-modal-close";
    closeBtn.setAttribute("aria-label", uiLabel("close"));
    closeBtn.textContent = "×";
    closeBtn.addEventListener("click", closeActiveModal);
    header.appendChild(title);
    header.appendChild(closeBtn);

    var body = document.createElement("div");
    body.className = "ostrata-modal-body ostrata-record-sidebar__body";

    var footer = document.createElement("div");
    footer.className = "ostrata-modal-footer ostrata-record-sidebar__footer";

    panel.appendChild(header);
    panel.appendChild(body);
    panel.appendChild(footer);
    overlay.appendChild(panel);
    overlay.appendChild(scrim);
    panel.addEventListener("click", function(e) {
      e.stopPropagation();
    });
    document.body.appendChild(overlay);
    anchorPanelOverlay(overlay);
    document.addEventListener("keydown", onEscapeClose);
    if (window.OSTRATA.suppressLlmRecordSidebars) {
      window.OSTRATA.suppressLlmRecordSidebars();
    }
    openRecordPanelOverlay(overlay);

    return { overlay: overlay, body: body, footer: footer, title: title, panel: panel };
  }

  function releaseOverlayViewport() {
    /* viewport sync owned by interaction guard */
  }

  function resolveFieldList(schemaBundle, requested) {
    var fields = [];
    var seen = {};
    function add(field) {
      if (!field || !field.apiName || seen[field.apiName]) return;
      seen[field.apiName] = true;
      fields.push(field);
    }
    // Always show the full schema in detail. Optional requested list only
    // reorders preferred fields to the top (AI used to truncate here).
    if (requested && requested.length) {
      requested.forEach(function(api) {
        add(fieldDef(schemaBundle, api));
      });
    }
    add(fieldDef(schemaBundle, "name"));
    (schemaBundle.fields || []).forEach(function(field) {
      if (field.apiName === "id") return;
      add(field);
    });
    add(fieldDef(schemaBundle, "createdAt"));
    return fields;
  }

  function openRecordDetailModal(spec) {
    var record = findRecord(spec.recordId, spec.schemaId);
    var schemaBundle = findSchemaBundle(spec.schemaId);
    if (!record || !schemaBundle) {
      if (window.OSTRATA.showToast) {
        window.OSTRATA.showToast("Could not open details — try Refresh.", "danger");
      }
      return;
    }

    var requested = (spec.fieldApis || spec.fields || [])
      .map(function(s) { return String(s).trim(); })
      .filter(Boolean);
    var fields = resolveFieldList(schemaBundle, requested);
    var shell = mountRecordPanelShell(record.name || schemaBundle.schemaName || "Record details");

    fields.forEach(function(field) {
      var row = document.createElement("div");
      row.className = "ostrata-modal-field";
      var label = document.createElement("div");
      label.className = "t-label";
      label.textContent = field.name;
      var value = document.createElement("div");
      value.className = "t-body-sm";
      var display = window.OSTRATA.displayValue(record, field.apiName, spec.schemaId);
      var raw = rawFieldValue(record, field.apiName);
      if (isEmailField(field, field.apiName) && raw) {
        var link = document.createElement("a");
        link.className = "ostrata-record-link";
        link.href = "mailto:" + encodeURIComponent(String(raw));
        link.textContent = display === "—" ? String(raw) : display;
        value.appendChild(link);
      } else {
        value.textContent = display;
      }
      row.appendChild(label);
      row.appendChild(value);
      shell.body.appendChild(row);
    });

    var closeBtn = document.createElement("button");
    closeBtn.type = "button";
    closeBtn.className = "ostrata-btn ostrata-btn--ghost";
    closeBtn.textContent = uiLabel("close");
    closeBtn.addEventListener("click", closeActiveModal);

    if (window.OSTRATA.openRecordEditor) {
      var editBtn = document.createElement("button");
      editBtn.type = "button";
      editBtn.className = "ostrata-btn";
      editBtn.textContent = uiLabel("edit");
      editBtn.addEventListener("click", function() {
        closeActiveModal();
        window.OSTRATA.openRecordEditor({
          recordId: spec.recordId,
          schemaId: spec.schemaId,
          fieldApis: requested.length ? requested : undefined,
        });
      });
      shell.footer.appendChild(editBtn);
    }

    shell.footer.appendChild(closeBtn);
  }

  function resolveEditorFields(schemaBundle, requested) {
    var seen = {};
    var list = [];
    function add(field) {
      if (!field || !field.apiName || seen[field.apiName]) return;
      if (field.apiName === "id") return;
      seen[field.apiName] = true;
      list.push(field);
    }
    // Always expose every editable field. AI data-edit-fields /
    // fieldApis used to subset the form and hide company, owner, etc.
    // Optional requested list only prioritizes those fields at the top.
    if (requested && requested.length) {
      requested.forEach(function(api) {
        var field = fieldDef(schemaBundle, api);
        if (field && !isReadOnlyField(field)) add(field);
      });
    }
    add(fieldDef(schemaBundle, "name"));
    (schemaBundle.fields || []).forEach(function(field) {
      if (!isReadOnlyField(field)) add(field);
    });
    return list;
  }

  function emptyRecord(schemaId) {
    return { id: "", name: "", schemaId: schemaId, customData: {} };
  }

  function openRecordCreatorModal(spec) {
    var schemaBundle = findSchemaBundle(spec.schemaId);
    if (!schemaBundle) {
      if (window.OSTRATA.showToast) {
        window.OSTRATA.showToast("Could not open create form — try Refresh.", "danger");
      }
      return;
    }
    if (window.OSTRATA.requirePermission && !window.OSTRATA.requirePermission("create", spec.schemaId)) {
      return;
    }

    var requested = (spec.fieldApis || spec.fields || [])
      .map(function(s) { return String(s).trim(); })
      .filter(Boolean);
    var editorFields = resolveEditorFields(schemaBundle, requested);
    var record = emptyRecord(spec.schemaId);
    var title = spec.title || ("New " + (schemaBundle.schemaName || "record"));
    var shell = mountRecordPanelShell(title);
    var fieldRows = {};
    var editors = [];

    editorFields.forEach(function(field) {
      if (!window.OSTRATA.createEditorField) return;
      try {
        var editor = window.OSTRATA.createEditorField({
          field: field,
          record: record,
          schemaId: spec.schemaId,
          shell: shell,
        });
        fieldRows[field.apiName] = editor.row;
        shell.body.appendChild(editor.row);
        editors.push(editor);
      } catch (err) {
        console.warn("[OSTRATA] createEditorField failed for", field && field.apiName, err);
      }
    });

    var saveBtn = null;
    appendPanelActions(shell.footer, [
      {
        className: "ostrata-btn ostrata-btn--ghost",
        label: uiLabel("cancel"),
        ariaLabel: uiLabel("cancel"),
        onClick: closeActiveModal,
      },
    ]);
    saveBtn = appendPanelActions(shell.footer, [
      {
        className: "ostrata-btn",
        label: spec.saveLabel || uiLabel("create"),
        ariaLabel: spec.saveLabel || uiLabel("create"),
        onClick: function() {
          var values = {};
          editors.forEach(function(editor) {
            var part = editor.collectValues();
            Object.keys(part).forEach(function(key) {
              values[key] = part[key];
            });
          });
          saveBtn.disabled = true;
          if (window.OSTRATA.clearFormBanner) window.OSTRATA.clearFormBanner(shell);
          window.OSTRATA.createRecord({
            schemaId: spec.schemaId,
            values: values,
          }).then(function() {
            closeActiveModal();
          }).catch(function(err) {
            if (
              window.OSTRATA.handleBridgePermissionError &&
              window.OSTRATA.handleBridgePermissionError(err, "create", spec.schemaId)
            ) {
              return;
            }
            if (window.OSTRATA.handleSaveError) {
              window.OSTRATA.handleSaveError(err, shell, fieldRows, schemaBundle);
            } else if (window.OSTRATA.showToast) {
              window.OSTRATA.showToast(err && err.message ? err.message : "Could not create record", "danger");
            }
          }).finally(function() {
            saveBtn.disabled = false;
          });
        },
      },
    ])[0];
  }

  function openRecordEditorModal(spec) {
    var record = findRecord(spec.recordId, spec.schemaId);
    var schemaBundle = findSchemaBundle(spec.schemaId);
    if (!record || !schemaBundle) {
      if (window.OSTRATA.showToast) {
        window.OSTRATA.showToast("Could not open editor — try Refresh.", "danger");
      }
      return;
    }
    if (window.OSTRATA.requirePermission && !window.OSTRATA.requirePermission("update", spec.schemaId)) {
      return;
    }

    var requested = (spec.fieldApis || spec.fields || [])
      .map(function(s) { return String(s).trim(); })
      .filter(Boolean);
    var editorFields = resolveEditorFields(schemaBundle, requested);

    var shell = mountRecordPanelShell(record.name || "Edit record");
    var fieldRows = {};
    var editors = [];

    editorFields.forEach(function(field) {
      if (!window.OSTRATA.createEditorField) return;
      try {
        var editor = window.OSTRATA.createEditorField({
          field: field,
          record: record,
          schemaId: spec.schemaId,
          shell: shell,
        });
        fieldRows[field.apiName] = editor.row;
        shell.body.appendChild(editor.row);
        editors.push(editor);
      } catch (err) {
        console.warn("[OSTRATA] createEditorField failed for", field && field.apiName, err);
      }
    });

    var saveBtn = null;
    appendPanelActions(shell.footer, [
      {
        className: "ostrata-btn ostrata-btn--ghost",
        label: uiLabel("cancel"),
        ariaLabel: uiLabel("cancel"),
        onClick: closeActiveModal,
      },
    ]);
    saveBtn = appendPanelActions(shell.footer, [
      {
        className: "ostrata-btn",
        label: uiLabel("save"),
        ariaLabel: uiLabel("save"),
        onClick: function() {
          var values = {};
          editors.forEach(function(editor) {
            var part = editor.collectValues();
            Object.keys(part).forEach(function(key) {
              values[key] = part[key];
            });
          });
          saveBtn.disabled = true;
          if (window.OSTRATA.clearFormBanner) window.OSTRATA.clearFormBanner(shell);
          window.OSTRATA.updateRecord({
            recordId: spec.recordId,
            schemaId: spec.schemaId,
            values: values,
          }).then(function() {
            closeActiveModal();
          }).catch(function(err) {
            if (
              window.OSTRATA.handleBridgePermissionError &&
              window.OSTRATA.handleBridgePermissionError(err, "update", spec.schemaId)
            ) {
              return;
            }
            if (window.OSTRATA.handleSaveError) {
              window.OSTRATA.handleSaveError(err, shell, fieldRows, schemaBundle);
            } else if (window.OSTRATA.showToast) {
              window.OSTRATA.showToast(err && err.message ? err.message : "Could not save", "danger");
            }
          }).finally(function() {
            saveBtn.disabled = false;
          });
        },
      },
    ])[0];
  }

  function ensureRecordThenOpen(spec, openFn) {
    if (!spec.recordId || !spec.schemaId) return;
    var record = findRecord(spec.recordId, spec.schemaId);
    var schemaBundle = findSchemaBundle(spec.schemaId);
    if (record && schemaBundle) {
      openFn(spec);
      return;
    }
    window.OSTRATA.fetchRecords({ schemaId: spec.schemaId, limit: 100 }).then(function(data) {
      if (data && data.records && window.OSTRATA.replaceSchemaRecords) {
        window.OSTRATA.replaceSchemaRecords(spec.schemaId, data.records);
      }
      openFn(spec);
    }).catch(function() {
      if (window.OSTRATA.showToast) {
        window.OSTRATA.showToast("Could not load record data. Try Refresh.", "danger");
      }
    });
  }

  window.OSTRATA.openRecordDetail = function(spec) {
    ensureRecordThenOpen(spec || {}, openRecordDetailModal);
  };

  window.OSTRATA.openRecordEditor = function(spec) {
    ensureRecordThenOpen(spec || {}, openRecordEditorModal);
  };

  window.OSTRATA.openRecordCreator = function(spec) {
    spec = spec || {};
    if (!spec.schemaId) return;
    openRecordCreatorModal(spec);
  };

  window.OSTRATA.closeModal = closeActiveModal;
})();
</script>`;
}
