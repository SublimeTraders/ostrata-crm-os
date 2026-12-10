/**
 * Last-injected runtime pass — wins over AI inline handlers.
 * Fixes record sidebar viewport in tall iframes + kanban drag/drop stage updates.
 */
export function buildLiveViewInteractionGuardScript(): string {
  return `<script>
(function() {
  if (!window.OSTRATA) return;

  function normalizeToken(value) {
    return String(value || "").trim().toLowerCase().normalize("NFD").replace(/\\p{M}/gu, "").replace(/[^a-z0-9]+/g, "_");
  }

  function findSchemaBundle(schemaId) {
    var schemas = (window.OSTRATA.seed && window.OSTRATA.seed.schemas) || [];
    if (schemaId) {
      var byId = schemas.find(function(s) { return s.schemaId === schemaId; });
      if (byId) return byId;
    }
    return schemas.length === 1 ? schemas[0] : null;
  }

  function findStageField(schemaBundle) {
    var fields = (schemaBundle && schemaBundle.fields) || [];
    var preferred = ["stage", "status", "state", "phase", "type", "lifecycle_stage"];
    for (var i = 0; i < preferred.length; i++) {
      var match = fields.find(function(f) {
        return f.apiName === preferred[i] && f.selectOptions && f.selectOptions.length;
      });
      if (match) return match;
    }
    return fields.find(function(f) { return f.selectOptions && f.selectOptions.length; }) || null;
  }

  function resolveStageOption(field, token) {
    if (!field || !field.selectOptions) return null;
    var norm = normalizeToken(token);
    if (!norm) return null;
    if (norm === "sans_etape" || norm === "unassigned" || norm === "no_stage") {
      return { apiName: "", label: token };
    }
    var direct = field.selectOptions.find(function(opt) {
      return normalizeToken(opt.apiName) === norm || normalizeToken(opt.label) === norm;
    });
    if (direct) return direct;
    return field.selectOptions.find(function(opt) {
      var apiNorm = normalizeToken(opt.apiName);
      var labelNorm = normalizeToken(opt.label);
      return apiNorm.indexOf(norm) >= 0 || norm.indexOf(apiNorm) >= 0 ||
        labelNorm.indexOf(norm) >= 0 || norm.indexOf(labelNorm) >= 0;
    }) || null;
  }

  function sanitizeUpdateValues(schemaId, values) {
    if (!values || values.name == null || values.name === "") return values || {};
    var bundle = findSchemaBundle(schemaId);
    var stageField = findStageField(bundle);
    if (!stageField || !stageField.selectOptions) return values;
    var nameNorm = normalizeToken(values.name);
    var matchingOpt = stageField.selectOptions.find(function(opt) {
      return normalizeToken(opt.label) === nameNorm || normalizeToken(opt.apiName) === nameNorm;
    });
    if (!matchingOpt) return values;
    var next = Object.assign({}, values);
    delete next.name;
    if (next[stageField.apiName] == null || next[stageField.apiName] === "") {
      next[stageField.apiName] = matchingOpt.apiName;
    }
    return next;
  }

  if (!window.OSTRATA.__updateRecordGuarded) {
    var originalUpdate = window.OSTRATA.updateRecord.bind(window.OSTRATA);
    window.OSTRATA.updateRecord = function(spec) {
      var next = Object.assign({}, spec || {});
      next.values = sanitizeUpdateValues(next.schemaId, next.values || {});
      return originalUpdate(next);
    };
    window.OSTRATA.__updateRecordGuarded = true;
  }

  function getVisibleIframeSlice() {
    var frame = window.frameElement;
    if (!frame) {
      return { top: 0, height: window.innerHeight || document.documentElement.clientHeight || 600 };
    }
    var rect = frame.getBoundingClientRect();
    var parentWin = window.parent;
    var viewportH = (parentWin && parentWin.innerHeight) || window.innerHeight || 600;
    var visibleTop = Math.max(rect.top, 0);
    var visibleBottom = Math.min(rect.bottom, viewportH);
    var visibleHeight = Math.max(240, visibleBottom - visibleTop);
    var offsetInIframe = Math.max(0, -rect.top);
    return { top: offsetInIframe, height: visibleHeight };
  }

  var viewportSyncHandler = null;
  var trackedOverlays = [];

  function applyOverlaySlice(overlay) {
    if (!overlay || !overlay.isConnected) return;
    var slice = getVisibleIframeSlice();
    var isRecordPanel = overlay.classList.contains("ostrata-record-panel-overlay");
    overlay.style.position = "fixed";
    overlay.style.top = slice.top + "px";
    overlay.style.left = "0";
    overlay.style.right = "0";
    overlay.style.bottom = "auto";
    overlay.style.width = "100%";
    overlay.style.height = slice.height + "px";
    overlay.style.zIndex = "100000";
    overlay.style.boxSizing = "border-box";
    if (isRecordPanel) {
      overlay.style.display = "block";
      overlay.style.padding = "0";
      overlay.style.overflow = "hidden";
      return;
    }
    overlay.style.display = "flex";
    overlay.style.alignItems = "center";
    overlay.style.justifyContent = "center";
    overlay.style.padding = "24px";
    overlay.style.overflow = "auto";
  }

  function resyncTrackedOverlays() {
    trackedOverlays = trackedOverlays.filter(function(overlay) {
      return overlay && overlay.isConnected;
    });
    trackedOverlays.forEach(applyOverlaySlice);
  }

  function ensureViewportSyncListeners() {
    if (viewportSyncHandler) return;
    viewportSyncHandler = resyncTrackedOverlays;
    window.addEventListener("resize", viewportSyncHandler);
    window.addEventListener("scroll", viewportSyncHandler, true);
    window.addEventListener("message", function(event) {
      var msg = event.data;
      if (!msg || msg.channel !== "ostrata-live-view-bridge") return;
      if (msg.type === "live_view_viewport_sync") {
        if (typeof msg.viewportHeight === "number" && msg.viewportHeight > 0) {
          window.__lvParentViewportHeight = Math.ceil(msg.viewportHeight);
        }
        resyncTrackedOverlays();
      }
    });
    try {
      if (window.parent && window.parent !== window) {
        window.parent.addEventListener("scroll", viewportSyncHandler, true);
        window.parent.addEventListener("resize", viewportSyncHandler);
      }
    } catch (err) {
      /* cross-origin guard */
    }
  }

  function anchorOverlayToVisibleSlice(overlay) {
    if (!overlay) return;
    if (trackedOverlays.indexOf(overlay) < 0) {
      trackedOverlays.push(overlay);
    }
    applyOverlaySlice(overlay);
    ensureViewportSyncListeners();
  }

  window.OSTRATA.anchorOverlayToVisibleSlice = anchorOverlayToVisibleSlice;
  window.OSTRATA.resyncLiveViewOverlays = resyncTrackedOverlays;

  function shouldPatchAsRuntimeOverlay(el) {
    if (!el || !el.classList) return false;
    return (
      el.classList.contains("ostrata-record-panel-overlay") ||
      el.classList.contains("ostrata-confirm-overlay") ||
      (el.classList.contains("ostrata-record-modal") && el.classList.contains("ostrata-record-panel-overlay"))
    );
  }

  function patchModalElement(modal) {
    if (!shouldPatchAsRuntimeOverlay(modal)) return;
    if (modal.dataset.ostrataViewportPatched === "1") return;
    modal.dataset.ostrataViewportPatched = "1";
    if (modal.parentNode !== document.body) {
      document.body.appendChild(modal);
    }
    anchorOverlayToVisibleSlice(modal);
  }

  function suppressLlmRecordSidebars() {
    var candidates = document.querySelectorAll(
      "aside, [class*='sidebar'], [class*='drawer'], [class*='panel'], [id*='sidebar'], [id*='drawer'], [data-record-panel], [data-record-form]",
    );
    candidates.forEach(function(el) {
      if (!el || !el.classList) return;
      if (el.classList.contains("ostrata-record-sidebar")) return;
      if (el.closest(".ostrata-record-panel-overlay")) return;
      if (el.dataset.ostrataLlmSidebarSuppressed === "1") return;
      var cs = window.getComputedStyle(el);
      var rect = el.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) return;
      var isLeftDocked =
        rect.width <= 520 &&
        rect.left <= 48 &&
        (cs.position === "fixed" || cs.position === "absolute" || cs.position === "sticky");
      var hasForm = el.querySelector("form, input, select, textarea");
      var hasRuntimeFooter = el.querySelector(".ostrata-record-sidebar__footer, .ostrata-modal-footer");
      if (!isLeftDocked || !hasForm || hasRuntimeFooter) return;
      el.style.display = "none";
      el.setAttribute("aria-hidden", "true");
      el.dataset.ostrataLlmSidebarSuppressed = "1";
    });
  }

  window.OSTRATA.suppressLlmRecordSidebars = suppressLlmRecordSidebars;

  function suppressEmbeddedLlmModals() {
    var selectors = [
      "[role=dialog]",
      "dialog[open]",
      ".modal-overlay",
      ".edit-modal",
      ".modal:not(.ostrata-record-sidebar)",
    ];
    selectors.forEach(function(selector) {
      try {
        document.querySelectorAll(selector).forEach(function(el) {
          if (shouldPatchAsRuntimeOverlay(el)) return;
          if (el.closest(".ostrata-record-panel-overlay")) return;
          if (el.classList.contains("ostrata-record-sidebar")) return;
          el.style.display = "none";
          el.setAttribute("aria-hidden", "true");
          el.dataset.ostrataLlmModalSuppressed = "1";
        });
      } catch (err) {
        /* ignore */
      }
    });
  }

  function scanForModals() {
    var selectors = [
      ".ostrata-record-panel-overlay",
      ".ostrata-confirm-overlay",
    ];
    selectors.forEach(function(selector) {
      try {
        document.querySelectorAll(selector).forEach(patchModalElement);
      } catch (err) {
        /* invalid selector in old browsers */
      }
    });
    suppressEmbeddedLlmModals();
    suppressLlmRecordSidebars();
  }

  var modalObserver = new MutationObserver(function() {
    scanForModals();
  });
  modalObserver.observe(document.documentElement, { childList: true, subtree: true, attributes: true, attributeFilter: ["class", "style", "open"] });

  function resolveRecordFromNode(node) {
    if (!node || !node.closest) return null;
    var card = node.closest("[data-record-id], [data-id], .kanban-card, .contact-card, article.card, .card");
    if (!card) return null;
    var recordId = card.getAttribute("data-record-id") || card.getAttribute("data-id");
    if (!recordId) return null;
    var schemaId = card.getAttribute("data-schema-id");
    if (!schemaId) {
      var parentSchema = card.closest("[data-schema-id]");
      schemaId = parentSchema ? parentSchema.getAttribute("data-schema-id") : null;
    }
    if (!schemaId) {
      var bundle = findSchemaBundle(null);
      schemaId = bundle ? bundle.schemaId : null;
    }
    if (!schemaId) return null;
    var record = (window.OSTRATA.recordsForSchema(schemaId) || []).find(function(r) { return r.id === recordId; });
    if (!record) return null;
    return { recordId: recordId, schemaId: schemaId, record: record, card: card };
  }

  function findKanbanColumn(node) {
    var current = node;
    while (current && current !== document.body) {
      if (current.dataset) {
        if (current.dataset.stage || current.dataset.columnStage || current.dataset.kanbanColumn) {
          return current;
        }
      }
      if (current.classList) {
        var className = String(current.className || "");
        if (
          current.classList.contains("kanban-column") ||
          current.classList.contains("board-column") ||
          current.classList.contains("ostrata-kanban__column") ||
          /\bcolumn\b/i.test(className) ||
          /\bcolonne\b/i.test(className) ||
          /\bstage\b/i.test(className) ||
          /\betape\b/i.test(className)
        ) {
          var hasCards = current.querySelector("[data-record-id], [data-id], .card, article");
          var hasTitle = current.querySelector("h1, h2, h3, h4, .column-title, .kanban-column-title");
          if (hasCards || hasTitle) return current;
        }
      }
      current = current.parentElement;
    }
    return null;
  }

  function inferStageFromColumn(column, stageField) {
    var explicit =
      column.getAttribute("data-stage") ||
      column.getAttribute("data-column-stage") ||
      column.getAttribute("data-status");
    if (explicit) {
      return resolveStageOption(stageField, explicit);
    }
    var titleEl = column.querySelector(
      "h1, h2, h3, h4, .column-title, .kanban-column-title, .ostrata-kanban__column-title, [data-stage-label]",
    );
    if (!titleEl) return null;
    var label = (titleEl.getAttribute("data-stage-label") || titleEl.textContent || "")
      .replace(/\\s*\\(\\d+\\)\\s*$/g, "")
      .trim();
    return resolveStageOption(stageField, label);
  }

  function cardsContainer(column) {
    return (
      column.querySelector(
        ".ostrata-kanban__cards, [data-kanban-cards], .kanban-cards, .cards, .card-list, .column-cards, .column-body",
      ) || column
    );
  }

  document.addEventListener("click", function(event) {
    var target = event.target;
    if (!target || !target.closest) return;
    if (target.closest(".ostrata-record-panel-overlay, .ostrata-record-sidebar, .ostrata-record-modal, .ostrata-modal-overlay, .ostrata-modal-panel, button, a, input, select, textarea, label")) {
      return;
    }
    var resolved = resolveRecordFromNode(target);
    if (!resolved || !window.OSTRATA.openRecordEditor) return;
    event.preventDefault();
    event.stopPropagation();
    event.stopImmediatePropagation();
    window.OSTRATA.openRecordEditor({
      recordId: resolved.recordId,
      schemaId: resolved.schemaId,
    });
  }, true);

  document.addEventListener("dragover", function(event) {
    var column = findKanbanColumn(event.target);
    if (!column) return;
    event.preventDefault();
    if (event.dataTransfer) event.dataTransfer.dropEffect = "move";
  }, true);

  document.addEventListener("drop", function(event) {
    var column = findKanbanColumn(event.target);
    if (!column) return;
    var recordId = event.dataTransfer ? event.dataTransfer.getData("text/plain") : "";
    if (!recordId) return;

    var bundle = findSchemaBundle(null);
    if (!bundle) return;
    var record = (window.OSTRATA.recordsForSchema(bundle.schemaId) || []).find(function(r) {
      return r.id === recordId;
    });
    if (!record) return;

    var stageField = findStageField(bundle);
    if (!stageField) return;
    var stageOpt = inferStageFromColumn(column, stageField);
    if (!stageOpt) return;

    event.preventDefault();
    event.stopPropagation();
    event.stopImmediatePropagation();

    var values = {};
    values[stageField.apiName] = stageOpt.apiName || "";

    var card =
      document.querySelector('[data-record-id="' + recordId + '"]') ||
      document.querySelector('[data-id="' + recordId + '"]');
    if (card) {
      cardsContainer(column).appendChild(card);
    }

    window.OSTRATA.updateRecord({
      recordId: recordId,
      schemaId: bundle.schemaId,
      values: values,
      skipRefresh: true,
    }).catch(function(err) {
      if (window.OSTRATA.showToast) {
        window.OSTRATA.showToast(err && err.message ? err.message : "Could not update stage", "danger");
      }
    });
  }, true);

  function bootGuards() {
    scanForModals();
    if (window.OSTRATA.wireExternalKanbanBoards) {
      window.OSTRATA.wireExternalKanbanBoards();
    }
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", bootGuards);
  } else {
    bootGuards();
  }
  window.addEventListener("load", bootGuards);
  window.addEventListener("ostrata-view-refreshed", bootGuards);
  setTimeout(bootGuards, 0);
  setTimeout(bootGuards, 250);
  setTimeout(bootGuards, 1000);
})();
</script>`;
}
