/** Kanban drag-and-drop + record links — injected into live view iframes. */
export function buildLiveViewKanbanScript(): string {
  return `<script>
(function() {
  var STAGE_ALIASES = {
    prospecting: ["prospecting", "prospect", "lead"],
    qualification: ["qualification", "qualify", "qualified"],
    solution_review: ["solution_review", "solution", "review"],
    proposal_sent: ["proposal_sent", "proposal"],
    negotiation: ["negotiation", "negotiate"],
    closed_won: ["closed_won", "won", "closedwon", "close_won"],
    closed_lost: ["closed_lost", "lost", "closedlost", "close_lost"],
  };

  function findSchemaBundle(schemaId, schemaApi) {
    var schemas = (window.OSTRATA.seed && window.OSTRATA.seed.schemas) || [];
    if (schemaId) {
      var byId = schemas.find(function(s) { return s.schemaId === schemaId; });
      if (byId) return byId;
    }
    if (schemaApi) {
      var needle = String(schemaApi).toLowerCase();
      return schemas.find(function(s) {
        return (
          (s.apiName && s.apiName.toLowerCase() === needle) ||
          (s.schemaName && s.schemaName.toLowerCase() === needle)
        );
      });
    }
    return null;
  }

  function findStageField(schemaBundle, fieldApi) {
    var fields = (schemaBundle && schemaBundle.fields) || [];
    if (fieldApi) {
      var explicit = fields.find(function(f) { return f.apiName === fieldApi; });
      if (explicit) return explicit;
    }
    var preferred = ["stage", "status", "state", "phase", "type", "lifecycle_stage"];
    for (var i = 0; i < preferred.length; i++) {
      var match = fields.find(function(f) {
        return f.apiName === preferred[i] && f.selectOptions && f.selectOptions.length;
      });
      if (match) return match;
    }
    return fields.find(function(f) { return f.selectOptions && f.selectOptions.length; }) || null;
  }

  function normalizeToken(value) {
    return String(value || "").trim().toLowerCase().replace(/[^a-z0-9]+/g, "_");
  }

  function resolveStageOption(field, token) {
    if (!field || !field.selectOptions) return null;
    var norm = normalizeToken(token);
    if (!norm) return null;

    var direct = field.selectOptions.find(function(opt) {
      return normalizeToken(opt.apiName) === norm || normalizeToken(opt.label) === norm;
    });
    if (direct) return direct;

    var aliasKeys = Object.keys(STAGE_ALIASES);
    for (var i = 0; i < aliasKeys.length; i++) {
      var api = aliasKeys[i];
      var aliases = STAGE_ALIASES[api];
      if (aliases.indexOf(norm) < 0) continue;
      var byAlias = field.selectOptions.find(function(opt) {
        return normalizeToken(opt.apiName) === api;
      });
      if (byAlias) return byAlias;
    }

    return field.selectOptions.find(function(opt) {
      var apiNorm = normalizeToken(opt.apiName);
      var labelNorm = normalizeToken(opt.label);
      return apiNorm.indexOf(norm) >= 0 || norm.indexOf(apiNorm) >= 0 ||
        labelNorm.indexOf(norm) >= 0 || norm.indexOf(labelNorm) >= 0;
    }) || null;
  }

  function canonicalStage(field, token) {
    var norm = normalizeToken(token);
    if (!norm || norm === "sans_etape" || norm === "unassigned" || norm === "no_stage") {
      return { apiName: "__none__", label: token || "Unassigned" };
    }
    var opt = resolveStageOption(field, token);
    return opt ? { apiName: opt.apiName, label: opt.label } : null;
  }

  function recordStageValue(record, field) {
    if (!field) return "";
    var raw = record.customData && record.customData[field.apiName];
    if (raw == null || raw === "") return "";
    var opt = resolveStageOption(field, raw);
    return opt ? opt.apiName : String(raw);
  }

  function stageMatchesRecord(columnStageApi, record, field) {
    var recordStage = recordStageValue(record, field);
    if (!recordStage) return normalizeToken(columnStageApi) === "__none__" || columnStageApi === "";
    return normalizeToken(recordStage) === normalizeToken(columnStageApi);
  }

  function patchLocalRecord(recordId, schemaId, values) {
    var list = window.OSTRATA.recordsForSchema(schemaId) || [];
    var record = list.find(function(r) { return r.id === recordId; });
    if (!record) return;
    record.customData = record.customData || {};
    Object.keys(values).forEach(function(key) {
      if (key === "name") {
        record.name = values[key];
      } else {
        record.customData[key] = values[key];
      }
    });
  }

  function parseStageList(schemaBundle, stageField, stagesAttr) {
    if (stagesAttr) {
      return stagesAttr.split(",").map(function(s) { return s.trim(); }).filter(Boolean).map(function(token) {
        var canon = canonicalStage(stageField, token);
        return canon || null;
      }).filter(Boolean);
    }
    if (stageField && stageField.selectOptions && stageField.selectOptions.length) {
      return stageField.selectOptions.map(function(opt) {
        return { apiName: opt.apiName, label: opt.label };
      });
    }
    return [{ apiName: "__none__", label: "Unassigned" }];
  }

  function inferStagesFromColumns(el, stageField) {
    var titles = el.querySelectorAll(".ostrata-kanban__column-title, [data-stage-label]");
    if (!titles.length) return null;
    var stages = [];
    titles.forEach(function(titleEl) {
      var text = (titleEl.getAttribute("data-stage-label") || titleEl.textContent || "").trim();
      var canon = canonicalStage(stageField, text);
      if (canon) stages.push(canon);
    });
    return stages.length ? stages : null;
  }

  function columnStageClass(apiName) {
    return "ostrata-kanban__column--" + normalizeToken(apiName);
  }

  function buildCard(record, schemaBundle, stageField) {
    var card = document.createElement("article");
    card.className = "ostrata-kanban__card";
    card.draggable = true;
    card.dataset.recordId = record.id;
    card.dataset.schemaId = record.schemaId;

    var title = document.createElement("button");
    title.type = "button";
    title.className = "ostrata-kanban__card-title ostrata-kanban__card-link";
    title.textContent = record.name || "Untitled";
    title.addEventListener("click", function(e) {
      e.stopPropagation();
      if (window.OSTRATA.openRecordEditor) {
        window.OSTRATA.openRecordEditor({ schemaId: record.schemaId, recordId: record.id });
      } else if (window.OSTRATA.openRecord) {
        window.OSTRATA.openRecord({ schemaId: record.schemaId, recordId: record.id });
      }
    });
    card.appendChild(title);

    var meta = document.createElement("p");
    meta.className = "ostrata-kanban__card-meta";
    var stageLabel = "";
    if (stageField) {
      var opt = resolveStageOption(stageField, recordStageValue(record, stageField));
      stageLabel = opt ? opt.label : (record.customData[stageField.apiName] || "");
    }
    meta.textContent = stageLabel || schemaBundle.schemaName || "";
    card.appendChild(meta);

    card.addEventListener("dragstart", function(e) {
      card.classList.add("ostrata-kanban__card--dragging");
      e.dataTransfer.setData("text/plain", record.id);
      e.dataTransfer.effectAllowed = "move";
    });
    card.addEventListener("dragend", function() {
      card.classList.remove("ostrata-kanban__card--dragging");
    });

    return card;
  }

  function cardsContainerForColumn(column) {
    return (
      column.querySelector(
        ".ostrata-kanban__cards, [data-kanban-cards], .kanban-cards, .cards, .card-list, .column-cards",
      ) || column
    );
  }

  function inferStageFromColumn(column, stageField) {
    var explicit =
      column.getAttribute("data-stage") ||
      column.getAttribute("data-column-stage") ||
      column.getAttribute("data-status");
    if (explicit) {
      var canon = canonicalStage(stageField, explicit);
      if (canon) return canon;
    }
    var titleEl = column.querySelector(
      ".ostrata-kanban__column-title, [data-stage-label], h2, h3, h4, .column-title, .kanban-column-title",
    );
    if (!titleEl) return null;
    var label = (titleEl.getAttribute("data-stage-label") || titleEl.textContent || "").replace(/\\s*\\(\\d+\\)\\s*$/, "").trim();
    return canonicalStage(stageField, label);
  }

  function findCardElement(recordId) {
    return (
      document.querySelector('[data-record-id="' + recordId + '"]') ||
      document.querySelector('[data-id="' + recordId + '"]')
    );
  }

  function applyStageDrop(options) {
    var recordId = options.recordId;
    var schemaBundle = options.schemaBundle;
    var stageField = options.stageField;
    var stage = options.stage;
    var cardEl = options.cardEl;
    var columnEl = options.columnEl;
    var onRerender = options.onRerender;

    var records = window.OSTRATA.recordsForSchema(schemaBundle.schemaId) || [];
    var record = records.find(function(r) { return r.id === recordId; });
    if (!record) return;

    var previousStage = recordStageValue(record, stageField);
    if (normalizeToken(previousStage) === normalizeToken(stage.apiName)) return;

    var values = {};
    values[stageField.apiName] = stage.apiName === "__none__" ? "" : stage.apiName;

    patchLocalRecord(record.id, schemaBundle.schemaId, values);

    if (cardEl && columnEl) {
      cardsContainerForColumn(columnEl).appendChild(cardEl);
    } else if (onRerender) {
      onRerender();
    }

    window.OSTRATA.updateRecord({
      recordId: record.id,
      schemaId: schemaBundle.schemaId,
      values: values,
      skipRefresh: true,
    }).catch(function(err) {
      var revert = {};
      revert[stageField.apiName] = previousStage;
      patchLocalRecord(record.id, schemaBundle.schemaId, revert);
      if (onRerender) onRerender();
      if (window.OSTRATA.showToast) {
        window.OSTRATA.showToast(err && err.message ? err.message : "Could not update stage", "danger");
      }
    });
  }

  function wireColumnDrop(column, stage, stageField, schemaBundle, el, renderOpts) {
    function onDragOver(e) {
      e.preventDefault();
      column.classList.add("ostrata-kanban__column--drop-target");
    }
    function onDragLeave() {
      column.classList.remove("ostrata-kanban__column--drop-target");
    }
    function onDrop(e) {
      e.preventDefault();
      e.stopPropagation();
      column.classList.remove("ostrata-kanban__column--drop-target");
      var recordId = e.dataTransfer.getData("text/plain");
      if (!recordId) return;

      var rerender = function() {
        el.dataset.kanbanRendered = "0";
        renderKanban(el, schemaBundle.schemaId, renderOpts);
      };

      applyStageDrop({
        recordId: recordId,
        schemaBundle: schemaBundle,
        stageField: stageField,
        stage: stage,
        cardEl: el ? null : findCardElement(recordId),
        columnEl: el ? null : column,
        onRerender: el && renderKanban ? rerender : null,
      });
    }

    column.addEventListener("dragover", onDragOver, true);
    column.addEventListener("dragleave", onDragLeave, true);
    column.addEventListener("drop", onDrop, true);
    var cardsWrap = column.querySelector(".ostrata-kanban__cards");
    if (cardsWrap) {
      cardsWrap.addEventListener("dragover", onDragOver, true);
      cardsWrap.addEventListener("dragleave", onDragLeave, true);
      cardsWrap.addEventListener("drop", onDrop, true);
    }
  }

  function renderKanban(el, schemaId, options) {
    if (!el) return;
    options = options || {};
    var schemaBundle = findSchemaBundle(schemaId, options.schemaApi || el.getAttribute("data-schema"));
    if (!schemaBundle) return;

    var stageField = findStageField(schemaBundle, options.stageField || el.getAttribute("data-stage-field"));
    if (!stageField) return;

    var stages =
      parseStageList(schemaBundle, stageField, options.stages || el.getAttribute("data-stages")) ||
      inferStagesFromColumns(el, stageField) ||
      parseStageList(schemaBundle, stageField, null);

    if (!stages.length) return;

    var records = window.OSTRATA.recordsForSchema(schemaBundle.schemaId) || [];
    el.innerHTML = "";
    el.classList.add("ostrata-kanban");
    el.dataset.kanbanRendered = "1";

    var renderOpts = {
      stageField: stageField.apiName,
      stages: stages.map(function(s) { return s.apiName; }).join(","),
      schemaApi: schemaBundle.apiName,
    };
    el.setAttribute("data-stages", renderOpts.stages);
    el.setAttribute("data-stage-field", stageField.apiName);

    stages.forEach(function(stage) {
      var column = document.createElement("section");
      column.className = "ostrata-kanban__column " + columnStageClass(stage.apiName);
      column.dataset.stage = stage.apiName;

      var heading = document.createElement("h3");
      heading.className = "ostrata-kanban__column-title";
      heading.textContent = stage.label;
      column.appendChild(heading);

      var cardsWrap = document.createElement("div");
      cardsWrap.className = "ostrata-kanban__cards";

      records
        .filter(function(record) { return stageMatchesRecord(stage.apiName, record, stageField); })
        .forEach(function(record) {
          cardsWrap.appendChild(buildCard(record, schemaBundle, stageField));
        });

      column.appendChild(cardsWrap);
      wireColumnDrop(column, stage, stageField, schemaBundle, el, renderOpts);
      el.appendChild(column);
    });
  }

  window.OSTRATA.renderKanban = renderKanban;

  function wireExternalKanbanBoards() {
    var schemas = (window.OSTRATA.seed && window.OSTRATA.seed.schemas) || [];
    schemas.forEach(function(schemaBundle) {
      var stageField = findStageField(schemaBundle, null);
      if (!stageField) return;

      var columnSelector = [
        "[data-stage]",
        "[data-column-stage]",
        "[data-kanban-column]",
        ".kanban-column",
        ".board-column",
        ".ostrata-kanban__column",
      ].join(",");

      document.querySelectorAll(columnSelector).forEach(function(column) {
        if (column.dataset.ostrataKanbanDrop === "1") return;
        if (column.closest("[data-kanban][data-kanban-rendered='1']")) return;
        var stage = inferStageFromColumn(column, stageField);
        if (!stage) return;
        column.dataset.ostrataKanbanDrop = "1";
        wireColumnDrop(column, stage, stageField, schemaBundle, null, null);
      });

      document.querySelectorAll("[data-record-id], [data-id]").forEach(function(card) {
        if (card.dataset.ostrataKanbanCard === "1") return;
        var recordId = card.getAttribute("data-record-id") || card.getAttribute("data-id");
        if (!recordId) return;
        var record = (window.OSTRATA.recordsForSchema(schemaBundle.schemaId) || []).find(function(r) {
          return r.id === recordId;
        });
        if (!record) return;
        card.dataset.ostrataKanbanCard = "1";
        if (!card.hasAttribute("draggable")) card.setAttribute("draggable", "true");
        card.addEventListener("dragstart", function(e) {
          card.classList.add("ostrata-kanban__card--dragging");
          e.dataTransfer.setData("text/plain", recordId);
          e.dataTransfer.effectAllowed = "move";
        });
        card.addEventListener("dragend", function() {
          card.classList.remove("ostrata-kanban__card--dragging");
        });
      });
    });
  }

  window.OSTRATA.wireExternalKanbanBoards = wireExternalKanbanBoards;

  /** Only auto-render explicit empty opt-in containers — never replace AI-built boards. */
  function autoRenderKanbans() {
    wireExternalKanbanBoards();
    document.querySelectorAll("[data-kanban]").forEach(function(el) {
      if (el.dataset.kanbanRendered === "1") return;
      if (el.children.length > 0) return;
      renderKanban(el, el.getAttribute("data-schema-id"), {
        schemaApi: el.getAttribute("data-schema"),
        stageField: el.getAttribute("data-stage-field"),
        stages: el.getAttribute("data-stages"),
      });
    });
  }

  window.addEventListener("ostrata-view-refreshed", function() {
    wireExternalKanbanBoards();
    document.querySelectorAll("[data-kanban]").forEach(function(el) {
      if (el.children.length > 0 && el.dataset.kanbanRendered !== "1") return;
      el.dataset.kanbanRendered = "0";
      if (el.children.length === 0) {
        renderKanban(el, el.getAttribute("data-schema-id"), {
          schemaApi: el.getAttribute("data-schema"),
          stageField: el.getAttribute("data-stage-field"),
          stages: el.getAttribute("data-stages"),
        });
      }
    });
  });

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", autoRenderKanbans);
  } else {
    autoRenderKanbans();
  }
})();
</script>`;
}
