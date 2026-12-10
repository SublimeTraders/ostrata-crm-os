/** In-iframe feedback — field errors, banners, toasts, confirm. No system alert/confirm. */
export function buildLiveViewFeedbackRuntimeScript(): string {
  return `<script>
(function() {
  function findSchemaBundle(schemaId) {
    var schemas = (window.OSTRATA.seed && window.OSTRATA.seed.schemas) || [];
    return schemas.find(function(s) { return s.schemaId === schemaId; }) || null;
  }

  function fieldByLabelOrApi(schemaBundle, token) {
    var needle = String(token || "").trim();
    if (!needle) return null;
    if (needle.toLowerCase() === "name") {
      return { apiName: "name", name: "Name", type: "text" };
    }
    return ((schemaBundle && schemaBundle.fields) || []).find(function(f) {
      return f.name === needle || f.apiName === needle;
    }) || null;
  }

  function parseSaveError(message, schemaBundle) {
    var text = String(message || "").trim();
    var fieldErrors = {};
    var general = text || "Could not save";

    var requiredMatch = /^Required fields missing:\\s*(.+?)\\.?\\s*$/i.exec(text);
    if (requiredMatch) {
      general = null;
      requiredMatch[1].split(",").forEach(function(part) {
        var label = part.trim();
        var field = fieldByLabelOrApi(schemaBundle, label);
        if (field) {
          fieldErrors[field.apiName] = "This field is required.";
        } else if (label) {
          general = (general ? general + " " : "") + label + " is required.";
        }
      });
      if (!general && Object.keys(fieldErrors).length === 0) {
        general = text;
      }
      return { fieldErrors: fieldErrors, general: general };
    }

    if (/email/i.test(text)) {
      var emailField = ((schemaBundle && schemaBundle.fields) || []).find(function(f) {
        return f.type === "email" || /email/i.test(f.apiName);
      });
      if (emailField) {
        fieldErrors[emailField.apiName] = text;
        return { fieldErrors: fieldErrors, general: null };
      }
    }

    return { fieldErrors: fieldErrors, general: general };
  }

  function clearFormBanner(shell) {
    if (!shell || !shell.body) return;
    var existing = shell.body.querySelector(".ostrata-form-banner");
    if (existing) existing.parentNode.removeChild(existing);
  }

  function showFormBanner(shell, message, variant) {
    if (!shell || !shell.body || !message) return;
    clearFormBanner(shell);
    var banner = document.createElement("div");
    banner.className = "ostrata-form-banner ostrata-form-banner--" + (variant || "danger");
    banner.setAttribute("role", "alert");
    banner.textContent = message;
    shell.body.insertBefore(banner, shell.body.firstChild);
  }

  function clearFieldRowError(row) {
    if (!row) return;
    row.classList.remove("ostrata-modal-field--error");
    var err = row.querySelector(".ostrata-field-error");
    if (err) err.parentNode.removeChild(err);
    var control = row.querySelector("input, select, textarea");
    if (control) control.classList.remove("ostrata-inline-input--error", "ostrata-inline-select--error");
  }

  function setFieldRowError(row, message) {
    if (!row) return;
    clearFieldRowError(row);
    row.classList.add("ostrata-modal-field--error");
    var err = document.createElement("p");
    err.className = "ostrata-field-error";
    err.setAttribute("role", "alert");
    err.textContent = message;
    row.appendChild(err);
    var control = row.querySelector("input, select, textarea");
    if (control) {
      control.classList.add(
        control.tagName === "SELECT" ? "ostrata-inline-select--error" : "ostrata-inline-input--error",
      );
      control.focus();
    }
  }

  function clearAllFieldRowErrors(fieldRows) {
    Object.keys(fieldRows || {}).forEach(function(api) {
      clearFieldRowError(fieldRows[api]);
    });
  }

  function applyFormErrors(shell, fieldRows, parsed) {
    clearFormBanner(shell);
    clearAllFieldRowErrors(fieldRows);
    if (!parsed) return;
    var firstFocus = false;
    Object.keys(parsed.fieldErrors || {}).forEach(function(api) {
      var row = fieldRows[api];
      if (row) {
        setFieldRowError(row, parsed.fieldErrors[api]);
        if (!firstFocus) firstFocus = true;
      }
    });
    if (parsed.general) {
      showFormBanner(shell, parsed.general, "danger");
    }
  }

  function showInlineControlError(control, message) {
    if (!control) return;
    control.classList.add("ostrata-inline-input--error");
    var parent = control.parentElement;
    if (!parent) return;
    var existing = parent.querySelector(".ostrata-field-error");
    if (existing) existing.parentNode.removeChild(existing);
    var err = document.createElement("p");
    err.className = "ostrata-field-error";
    err.setAttribute("role", "alert");
    err.textContent = message;
    parent.appendChild(err);
  }

  function clearInlineControlError(control) {
    if (!control) return;
    control.classList.remove("ostrata-inline-input--error", "ostrata-inline-select--error");
    var parent = control.parentElement;
    if (!parent) return;
    var existing = parent.querySelector(".ostrata-field-error");
    if (existing) existing.parentNode.removeChild(existing);
  }

  var PERMISSION_ACTION_LABELS = {
    create: "Create",
    update: "Edit",
    delete: "Delete",
    view: "View",
  };

  function canPerformAction(action, schemaId) {
    if (!schemaId || !window.OSTRATA) return false;
    if (action === "create") return window.OSTRATA.canCreateRecord(schemaId);
    if (action === "update") return window.OSTRATA.canUpdateRecord(schemaId);
    if (action === "delete") return window.OSTRATA.canDeleteRecord(schemaId);
    if (action === "view") return window.OSTRATA.canViewSchema(schemaId);
    return false;
  }

  function permissionDeniedMessage(action, schemaId) {
    var bundle = findSchemaBundle(schemaId);
    var objectName = bundle && bundle.schemaName ? bundle.schemaName : "this object";
    var label = PERMISSION_ACTION_LABELS[action] || String(action || "access");
    return (
      "You do not have permission to " +
      label.toLowerCase() +
      " " +
      objectName +
      " records. Contact your workspace admin to grant " +
      label +
      " access for " +
      objectName +
      "."
    );
  }

  function dismissPermissionBanner() {
    var existing = document.querySelector(".ostrata-permission-banner");
    if (existing && existing.parentNode) existing.parentNode.removeChild(existing);
  }

  function showPermissionDenied(action, schemaId) {
    var message = permissionDeniedMessage(action, schemaId);
    dismissPermissionBanner();
    var banner = document.createElement("div");
    banner.className = "ostrata-permission-banner";
    banner.setAttribute("role", "alert");
    var text = document.createElement("p");
    text.className = "ostrata-permission-banner__text";
    text.textContent = message;
    var dismiss = document.createElement("button");
    dismiss.type = "button";
    dismiss.className = "ostrata-permission-banner__dismiss";
    dismiss.setAttribute("aria-label", "Dismiss");
    dismiss.textContent = "×";
    dismiss.addEventListener("click", dismissPermissionBanner);
    banner.appendChild(text);
    banner.appendChild(dismiss);
    if (document.body.firstChild) {
      document.body.insertBefore(banner, document.body.firstChild);
    } else {
      document.body.appendChild(banner);
    }
    showToast(message, "danger");
  }

  function requirePermission(action, schemaId) {
    if (!schemaId) return false;
    if (canPerformAction(action, schemaId)) return true;
    showPermissionDenied(action, schemaId);
    return false;
  }

  function isPermissionErrorMessage(message) {
    return /do not have permission/i.test(String(message || ""));
  }

  function handleBridgePermissionError(err, action, schemaId) {
    var message = err && err.message ? err.message : "";
    if (isPermissionErrorMessage(message) && schemaId && action) {
      showPermissionDenied(action, schemaId);
      return true;
    }
    return false;
  }

  var toastTimer = null;
  function showToast(message, variant) {
    var existing = document.querySelector(".ostrata-live-toast");
    if (existing) existing.parentNode.removeChild(existing);
    if (toastTimer) clearTimeout(toastTimer);

    var toast = document.createElement("div");
    toast.className = "ostrata-live-toast ostrata-live-toast--" + (variant || "danger");
    toast.setAttribute("role", "alert");
    toast.textContent = message;
    document.body.appendChild(toast);

    toastTimer = setTimeout(function() {
      if (toast.parentNode) toast.parentNode.removeChild(toast);
      toastTimer = null;
    }, 5200);
  }

  function closeConfirmDialog() {
    var existing = document.querySelector(".ostrata-confirm-overlay");
    if (existing && existing.parentNode) existing.parentNode.removeChild(existing);
  }

  function confirmAction(spec) {
    spec = spec || {};
    closeConfirmDialog();

    var overlay = document.createElement("div");
    overlay.className = "ostrata-confirm-overlay";

    var panel = document.createElement("div");
    panel.className = "ostrata-modal-panel ostrata-card";

    var title = document.createElement("h2");
    title.className = "t-title ostrata-modal-title";
    title.textContent = spec.title || "Confirm";

    var body = document.createElement("p");
    body.className = "t-body-sm";
    body.textContent = spec.message || "Are you sure?";

    var footer = document.createElement("div");
    footer.className = "ostrata-modal-footer";

    var cancelBtn = document.createElement("button");
    cancelBtn.type = "button";
    cancelBtn.className = "ostrata-btn ostrata-btn--ghost";
    cancelBtn.textContent = spec.cancelLabel || "Cancel";
    cancelBtn.addEventListener("click", function() {
      closeConfirmDialog();
      if (spec.onCancel) spec.onCancel();
    });

    var confirmBtn = document.createElement("button");
    confirmBtn.type = "button";
    confirmBtn.className = "ostrata-btn";
    if (spec.destructive) confirmBtn.classList.add("ostrata-btn--danger");
    confirmBtn.textContent = spec.confirmLabel || "Confirm";
    confirmBtn.addEventListener("click", function() {
      closeConfirmDialog();
      if (spec.onConfirm) spec.onConfirm();
    });

    footer.appendChild(cancelBtn);
    footer.appendChild(confirmBtn);
    panel.appendChild(title);
    panel.appendChild(body);
    panel.appendChild(footer);
    overlay.appendChild(panel);
    overlay.addEventListener("click", function(e) {
      if (e.target === overlay) {
        closeConfirmDialog();
        if (spec.onCancel) spec.onCancel();
      }
    });
    document.body.appendChild(overlay);
  }

  function deleteRecordWithConfirm(spec) {
    spec = spec || {};
    if (!spec.recordId || !spec.schemaId) return;
    if (!requirePermission("delete", spec.schemaId)) return;
    confirmAction({
      title: "Delete record?",
      message: spec.recordLabel
        ? "Delete " + spec.recordLabel + "? This cannot be undone."
        : "Delete this record? This cannot be undone.",
      confirmLabel: "Delete",
      destructive: true,
      onConfirm: function() {
        window.OSTRATA.deleteRecord({
          recordId: spec.recordId,
          schemaId: spec.schemaId,
        }).catch(function(err) {
          if (!handleBridgePermissionError(err, "delete", spec.schemaId)) {
            showToast(err && err.message ? err.message : "Could not delete", "danger");
          }
        });
      },
    });
  }

  function inferPermissionAction(message) {
    var text = String(message || "");
    if (/create/i.test(text)) return "create";
    if (/delete/i.test(text)) return "delete";
    if (/view/i.test(text)) return "view";
    if (/update|edit/i.test(text)) return "update";
    return "update";
  }

  function handleSaveError(err, shell, fieldRows, schemaBundle) {
    var message = err && err.message ? err.message : "Could not save";
    if (isPermissionErrorMessage(message) && schemaBundle && schemaBundle.schemaId) {
      showPermissionDenied(inferPermissionAction(message), schemaBundle.schemaId);
      return;
    }
    var parsed = parseSaveError(message, schemaBundle);
    if (shell && fieldRows) {
      applyFormErrors(shell, fieldRows, parsed);
      return;
    }
    showToast(message, "danger");
  }

  window.OSTRATA.parseSaveError = parseSaveError;
  window.OSTRATA.applyFormErrors = applyFormErrors;
  window.OSTRATA.showFormBanner = showFormBanner;
  window.OSTRATA.clearFormBanner = clearFormBanner;
  window.OSTRATA.setFieldRowError = setFieldRowError;
  window.OSTRATA.clearFieldRowError = clearFieldRowError;
  window.OSTRATA.showInlineControlError = showInlineControlError;
  window.OSTRATA.clearInlineControlError = clearInlineControlError;
  window.OSTRATA.showToast = showToast;
  window.OSTRATA.confirmAction = confirmAction;
  window.OSTRATA.deleteRecordWithConfirm = deleteRecordWithConfirm;
  window.OSTRATA.handleSaveError = handleSaveError;
  window.OSTRATA.permissionDeniedMessage = permissionDeniedMessage;
  window.OSTRATA.showPermissionDenied = showPermissionDenied;
  window.OSTRATA.requirePermission = requirePermission;
  window.OSTRATA.handleBridgePermissionError = handleBridgePermissionError;
})();
</script>`;
}
