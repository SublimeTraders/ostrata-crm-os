/** Expandable related-record panels for parent rows (lookup child → parent). */

export function buildLiveViewRelatedRecordsRuntimeScript(): string {
  return `<script>
(function() {
  function findSchemaBundle(schemaId) {
    var schemas = (window.OSTRATA.seed && window.OSTRATA.seed.schemas) || [];
    return schemas.find(function(s) { return s.schemaId === schemaId; }) || null;
  }

  function resolveRecordId(el) {
    var direct = el.getAttribute("data-record-id") || el.getAttribute("data-id");
    if (direct) return direct;
    var row = el.closest("tr");
    if (row) {
      var inRow = row.querySelector("[data-record-id], [data-id]");
      if (inRow) return inRow.getAttribute("data-record-id") || inRow.getAttribute("data-id");
    }
    var parent = el.closest("[data-record-id], [data-id]");
    return parent ? (parent.getAttribute("data-record-id") || parent.getAttribute("data-id")) : null;
  }

  function resolveSchemaId(el) {
    var direct = el.getAttribute("data-schema-id");
    if (direct) return direct;
    var row = el.closest("tr");
    if (row) {
      var inRow = row.querySelector("[data-schema-id]");
      if (inRow) return inRow.getAttribute("data-schema-id");
    }
    var parent = el.closest("[data-schema-id]");
    return parent ? parent.getAttribute("data-schema-id") : null;
  }

  function filterRelations(relations, filterAttr) {
    if (!filterAttr) return relations;
    var allowed = filterAttr.split(",").map(function(s) { return s.trim().toLowerCase(); }).filter(Boolean);
    if (!allowed.length) return relations;
    return relations.filter(function(rel) {
      return allowed.some(function(token) {
        return (
          rel.childSchemaApiName.toLowerCase() === token ||
          rel.childSchemaName.toLowerCase() === token ||
          rel.childSchemaId.toLowerCase() === token ||
          rel.fieldApiName.toLowerCase() === token
        );
      });
    });
  }

  function relatedFromSeed(parentRecordId, relation) {
    return (window.OSTRATA.recordsForSchema(relation.childSchemaId) || []).filter(function(record) {
      var customData = record.customData || {};
      return customData[relation.fieldApiName] === parentRecordId;
    });
  }

  function pickDisplayFields(schemaBundle) {
    var preferred = ["name", "email", "stage", "status", "type", "amount", "phone"];
    var fields = (schemaBundle && schemaBundle.fields) || [];
    var picked = [];
    var seen = {};
    preferred.forEach(function(api) {
      if (api === "name") return;
      var field = fields.find(function(f) { return f.apiName === api; });
      if (field && !seen[api]) {
        picked.push(api);
        seen[api] = true;
      }
    });
    fields.forEach(function(field) {
      if (picked.length >= 3) return;
      if (field.apiName === "id" || seen[field.apiName]) return;
      if (field.type === "lookup" || field.type === "address" || field.type === "text_long") return;
      picked.push(field.apiName);
      seen[field.apiName] = true;
    });
    return picked;
  }

  function fieldLabel(schemaBundle, apiName) {
    if (apiName === "createdAt") return "Created";
    if (apiName === "name") return "Name";
    var field = ((schemaBundle && schemaBundle.fields) || []).find(function(f) {
      return f.apiName === apiName;
    });
    return field ? field.name : apiName;
  }

  function cellValue(record, apiName, schemaBundle) {
    if (window.OSTRATA.displayValue) {
      return window.OSTRATA.displayValue(record, apiName, schemaBundle && schemaBundle.schemaId);
    }
    if (apiName === "name") return record.name || "—";
    var value = (record.customData || {})[apiName];
    return value == null || value === "" ? "—" : String(value);
  }

  function formatDate(raw) {
    if (!raw) return "—";
    try {
      var d = new Date(raw);
      if (Number.isNaN(d.getTime())) return String(raw);
      return d.toLocaleDateString(undefined, { year: "numeric", month: "short", day: "numeric" });
    } catch (e) {
      return String(raw);
    }
  }

  function renderRelatedTable(records, schemaBundle, fieldApis) {
    var table = document.createElement("table");
    table.className = "ostrata-table ostrata-related-table";
    var thead = document.createElement("thead");
    var headRow = document.createElement("tr");
    ["name"].concat(fieldApis).concat(["createdAt"]).forEach(function(api) {
      var th = document.createElement("th");
      th.textContent = fieldLabel(schemaBundle, api);
      headRow.appendChild(th);
    });
    var actionsTh = document.createElement("th");
    actionsTh.textContent = "Actions";
    headRow.appendChild(actionsTh);
    thead.appendChild(headRow);
    table.appendChild(thead);

    var tbody = document.createElement("tbody");
    if (!records.length) {
      var emptyRow = document.createElement("tr");
      var emptyCell = document.createElement("td");
      emptyCell.colSpan = fieldApis.length + 3;
      emptyCell.className = "ostrata-empty";
      emptyCell.textContent = "No related records";
      emptyRow.appendChild(emptyCell);
      tbody.appendChild(emptyRow);
    } else {
      records.forEach(function(record) {
        var tr = document.createElement("tr");
        tr.setAttribute("data-row-record", "");
        tr.setAttribute("data-record-id", record.id);
        tr.setAttribute("data-schema-id", record.schemaId);
        tr.setAttribute("data-row-action", "edit");
        tr.style.cursor = "pointer";

        ["name"].concat(fieldApis).forEach(function(api) {
          var td = document.createElement("td");
          if (api === "name") {
            var link = document.createElement("button");
            link.type = "button";
            link.className = "ostrata-record-link";
            link.setAttribute("data-edit-record", "");
            link.setAttribute("data-record-id", record.id);
            link.setAttribute("data-schema-id", record.schemaId);
            link.textContent = record.name || "—";
            if (record.name) link.title = record.name;
            td.appendChild(link);
          } else {
            td.textContent = cellValue(record, api, schemaBundle);
          }
          tr.appendChild(td);
        });

        var createdTd = document.createElement("td");
        createdTd.textContent = formatDate(record.createdAt);
        tr.appendChild(createdTd);

        var actionsTd = document.createElement("td");
        var editBtn = document.createElement("button");
        editBtn.type = "button";
        editBtn.className = "ostrata-btn ostrata-btn--ghost";
        editBtn.setAttribute("data-edit-record", "");
        editBtn.setAttribute("data-record-id", record.id);
        editBtn.setAttribute("data-schema-id", record.schemaId);
        editBtn.textContent = "Edit";
        actionsTd.appendChild(editBtn);
        tr.appendChild(actionsTd);
        tbody.appendChild(tr);
      });
    }
    table.appendChild(tbody);
    return table;
  }

  function ensurePanelRow(mainRow) {
    var next = mainRow.nextElementSibling;
    if (next && next.classList.contains("ostrata-related-panel")) {
      return next;
    }
    var panelRow = document.createElement("tr");
    panelRow.className = "ostrata-related-panel";
    panelRow.hidden = true;
    var cell = document.createElement("td");
    cell.colSpan = Math.max(mainRow.children.length, 1);
    cell.className = "ostrata-related-panel__cell";
    var shell = document.createElement("div");
    shell.className = "ostrata-related-panel__content ostrata-card";
    cell.appendChild(shell);
    panelRow.appendChild(cell);
    mainRow.parentNode.insertBefore(panelRow, mainRow.nextSibling);
    return panelRow;
  }

  function setToggleLabel(button, expanded) {
    var showLabel = button.getAttribute("data-related-show-label") || "Show related";
    var hideLabel = button.getAttribute("data-related-hide-label") || "Hide related";
    var current = (button.textContent || "").trim();
    var prefixMatch = current.match(/^([^\\w]*)/);
    var prefix = prefixMatch ? prefixMatch[1] : "";
    button.textContent = prefix + (expanded ? hideLabel : showLabel);
  }

  function renderPanelContent(shell, groups) {
    shell.innerHTML = "";
    if (!groups.length) {
      var empty = document.createElement("p");
      empty.className = "ostrata-empty";
      empty.textContent = "No related objects configured for this record type.";
      shell.appendChild(empty);
      return;
    }
    groups.forEach(function(group) {
      var block = document.createElement("section");
      block.className = "ostrata-related-group";
      var title = document.createElement("div");
      title.className = "t-label-caps ostrata-related-group__title";
      title.textContent = group.relation.childSchemaName + " (" + group.records.length + ")";
      block.appendChild(title);
      block.appendChild(renderRelatedTable(group.records, group.schemaBundle, group.fieldApis));
      shell.appendChild(block);
    });
  }

  function fetchRelatedRecords(parentRecordId, parentSchemaId, relation) {
    if (window.OSTRATA.fetchRelatedRecords) {
      return window.OSTRATA.fetchRelatedRecords({
        parentRecordId: parentRecordId,
        parentSchemaId: parentSchemaId,
        childSchemaId: relation.childSchemaId,
        fieldApiName: relation.fieldApiName,
      }).then(function(data) {
        return (data && data.records) || relatedFromSeed(parentRecordId, relation);
      }).catch(function() {
        return relatedFromSeed(parentRecordId, relation);
      });
    }
    return Promise.resolve(relatedFromSeed(parentRecordId, relation));
  }

  function loadRelatedPanel(mainRow, button) {
    var parentRecordId = resolveRecordId(button) || resolveRecordId(mainRow);
    var parentSchemaId = resolveSchemaId(button) || resolveSchemaId(mainRow);
    if (!parentRecordId || !parentSchemaId) return Promise.resolve();

    var panelRow = ensurePanelRow(mainRow);
    var shell = panelRow.querySelector(".ostrata-related-panel__content");
    if (!shell) return Promise.resolve();

    shell.innerHTML = '<p class="ostrata-empty">Loading related records…</p>';

    var parentBundle = findSchemaBundle(parentSchemaId);
    var relations = filterRelations(
      (parentBundle && parentBundle.reverseLookups) || [],
      button.getAttribute("data-related-child"),
    );

    if (!relations.length) {
      renderPanelContent(shell, []);
      return Promise.resolve();
    }

    return Promise.all(
      relations.map(function(relation) {
        return fetchRelatedRecords(parentRecordId, parentSchemaId, relation).then(function(records) {
          var childBundle = findSchemaBundle(relation.childSchemaId);
          return {
            relation: relation,
            records: records,
            schemaBundle: childBundle,
            fieldApis: pickDisplayFields(childBundle),
          };
        });
      }),
    ).then(function(groups) {
      renderPanelContent(shell, groups);
      if (window.OSTRATA.reportLiveViewHeight) {
        window.OSTRATA.reportLiveViewHeight();
      }
    });
  }

  function toggleRelated(button) {
    var mainRow = button.closest("tr");
    if (!mainRow) return;
    var panelRow = ensurePanelRow(mainRow);
    var expanded = !panelRow.hidden;
    if (expanded) {
      panelRow.hidden = true;
      setToggleLabel(button, false);
      if (window.OSTRATA.reportLiveViewHeight) window.OSTRATA.reportLiveViewHeight();
      return;
    }
    panelRow.hidden = false;
    setToggleLabel(button, true);
    loadRelatedPanel(mainRow, button);
  }

  window.OSTRATA.reverseLookupsFor = function(schemaId) {
    var bundle = findSchemaBundle(schemaId);
    return (bundle && bundle.reverseLookups) || [];
  };

  window.OSTRATA.relatedRecordsFromSeed = function(parentRecordId, relation) {
    return relatedFromSeed(parentRecordId, relation);
  };

  window.OSTRATA.toggleRelatedRow = function(button) {
    toggleRelated(button);
  };

  document.addEventListener("click", function(event) {
    var target = event.target;
    if (!target || !target.closest) return;
    var toggle = target.closest("[data-toggle-related]");
    if (!toggle) return;
    event.preventDefault();
    event.stopPropagation();
    toggleRelated(toggle);
  }, true);

  function wireLikelyRelatedButtons() {
    document.querySelectorAll("button, [role=\\"button\\"], a").forEach(function(el) {
      if (el.hasAttribute("data-toggle-related")) return;
      var text = (el.textContent || "").trim();
      if (!/show\\s+related|hide\\s+related/i.test(text)) return;
      var row = el.closest("tr");
      if (!resolveRecordId(el) && !row) return;
      el.setAttribute("data-toggle-related", "");
    });
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", wireLikelyRelatedButtons);
  } else {
    wireLikelyRelatedButtons();
  }
})();
</script>`;
}
