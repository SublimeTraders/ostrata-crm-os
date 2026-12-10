/** Inline JS helpers injected into live view iframes — render pre-aggregated datasets. */
export function buildLiveViewRuntimeHelpersScript(): string {
  return `<script>
(function() {
  function clear(el) {
    if (el) el.innerHTML = "";
  }

  function noData(el, label) {
    if (!el) return;
    el.innerHTML = '<p class="ostrata-empty">No data for ' + label + "</p>";
  }

  function renderMetric(el, ds) {
    clear(el);
    if (!ds || ds.kind !== "metric") return noData(el, ds && ds.key ? ds.key : "metric");
    var sizeMap = {
      sm: "t-subtitle",
      md: "",
      lg: "t-headline",
      xl: "t-display",
      display: "t-display"
    };
    var sizeKey = el.getAttribute("data-metric-size") || "";
    var valueClass = ["ostrata-metric__value", sizeMap[sizeKey] || "", el.getAttribute("data-metric-value-class") || ""]
      .filter(Boolean)
      .join(" ");
    el.innerHTML =
      '<div class="ostrata-metric">' +
      '<div class="' + valueClass + '">' + (ds.metricValue || "0") + "</div>" +
      '<div class="ostrata-metric__label">' + (ds.metricLabel || ds.objectName || "") + "</div>" +
      "</div>";
  }

  function renderTable(el, ds) {
    clear(el);
    if (!ds || ds.kind !== "table" || !ds.tableRows || !ds.tableRows.length) {
      return noData(el, ds && ds.key ? ds.key : "table");
    }
    var cols = ds.tableColumns || [];
    var table = document.createElement("table");
    table.className = "ostrata-table";
    var thead = document.createElement("thead");
    var headRow = document.createElement("tr");
    cols.forEach(function(col) {
      var th = document.createElement("th");
      th.textContent = col.label || col.apiName;
      headRow.appendChild(th);
    });
    thead.appendChild(headRow);
    table.appendChild(thead);
    var tbody = document.createElement("tbody");
    ds.tableRows.forEach(function(row) {
      var tr = document.createElement("tr");
      cols.forEach(function(col) {
        var td = document.createElement("td");
        td.textContent = (row.cells && row.cells[col.apiName]) || "—";
        if (row.cells && row.cells[col.apiName]) td.title = row.cells[col.apiName];
        tr.appendChild(td);
      });
      tbody.appendChild(tr);
    });
    table.appendChild(tbody);
    el.appendChild(table);
  }

  window.OSTRATA.renderDataset = function(el, key, chartKind) {
    if (!el) return;
    var rawKey = key || el.getAttribute("data-key") || "";
    var normalizedKey = window.OSTRATA.normalizeDatasetKey
      ? window.OSTRATA.normalizeDatasetKey(rawKey)
      : rawKey;
    if (normalizedKey !== rawKey) {
      el.setAttribute("data-key", normalizedKey);
    }
    var ds = window.OSTRATA.resolveDataset
      ? window.OSTRATA.resolveDataset(normalizedKey)
      : (window.OSTRATA.datasets || {})[normalizedKey];
    if (!ds) return noData(el, normalizedKey);
    el.classList.add("ostrata-chart");
    var kind = chartKind || el.getAttribute("data-chart") || "bar";
    var normalizedKind = window.OSTRATA.normalizeChartKind
      ? window.OSTRATA.normalizeChartKind(kind)
      : kind;
    if (ds.kind === "metric") {
      if (normalizedKind === "gauge" && window.OSTRATA.renderGaugeChart) {
        return window.OSTRATA.renderGaugeChart(
          el,
          [{ name: ds.metricLabel || ds.objectName || "Total", value: Number(ds.metricValue) || 0 }],
          ds.metricLabel || key,
        );
      }
      return renderMetric(el, ds);
    }
    if (ds.kind === "table") return renderTable(el, ds);
    var series = ds.series || [];
    var title = ds.seriesLabel || normalizedKey;
    if (window.OSTRATA.renderSeriesChart) {
      return window.OSTRATA.renderSeriesChart(el, series, title, kind);
    }
    return noData(el, key);
  };

  window.OSTRATA.renderMetric = renderMetric;
  window.OSTRATA.renderTable = renderTable;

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
          (s.schemaName && s.schemaName.toLowerCase() === needle) ||
          (s.schemaId && s.schemaId.toLowerCase() === needle)
        );
      });
    }
    return null;
  }

  function fieldApisFromThead(schemaBundle, thead) {
    if (!thead) return null;
    var ths = thead.querySelectorAll("th");
    if (!ths.length) return null;
    var fields = (schemaBundle && schemaBundle.fields) || [];
    var apis = [];
    ths.forEach(function(th) {
      var label = (th.textContent || "").trim().toLowerCase();
      if (!label) return;
      if (label === "created" || label.indexOf("created") >= 0) {
        apis.push("createdAt");
        return;
      }
      if (label === "name") {
        apis.push("name");
        return;
      }
      var match = fields.find(function(f) {
        return (
          f.name.toLowerCase() === label ||
          f.apiName.toLowerCase() === label.replace(/[^a-z0-9_]+/g, "_")
        );
      });
      if (match) {
        apis.push(match.apiName);
        return;
      }
      if (label.indexOf("revenue") >= 0 || label.indexOf("employee") >= 0) {
        var partial = fields.find(function(f) {
          var n = f.name.toLowerCase();
          var a = f.apiName.toLowerCase();
          return n.indexOf(label.replace(/[^a-z]/g, "")) >= 0 || a.indexOf("revenue") >= 0 || a.indexOf("employee") >= 0;
        });
        if (partial) apis.push(partial.apiName);
      }
    });
    return apis.length ? apis : null;
  }

  function pickFieldApis(schemaBundle, dataFieldsAttr) {
    if (dataFieldsAttr) {
      return dataFieldsAttr.split(",").map(function(s) { return s.trim(); }).filter(Boolean);
    }
    var preferred = ["name", "title", "first_name", "last_name", "email", "type", "stage", "status", "industry"];
    var fields = (schemaBundle && schemaBundle.fields) || [];
    var picked = [];
    var seen = {};
    preferred.forEach(function(api) {
      var field = fields.find(function(f) { return f.apiName === api; });
      if (field && !seen[api]) { picked.push(api); seen[api] = true; }
    });
    fields.forEach(function(field) {
      if (picked.length >= 8) return;
      if (field.apiName === "id" || seen[field.apiName]) return;
      picked.push(field.apiName);
      seen[field.apiName] = true;
    });
    if (picked.indexOf("createdAt") < 0 && picked.length < 8) picked.push("createdAt");
    return picked.length ? picked : ["name"];
  }

  function fieldLabel(schemaBundle, apiName) {
    if (apiName === "createdAt") return "Created";
    if (apiName === "updatedAt") return "Updated";
    if (apiName === "name") return "Name";
    var field = ((schemaBundle && schemaBundle.fields) || []).find(function(f) { return f.apiName === apiName; });
    return field ? field.name : apiName;
  }

  function formatDateValue(raw) {
    if (!raw) return "—";
    try {
      var trimmed = String(raw).trim();
      var d;
      if (/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) {
        var parts = trimmed.split("-");
        d = new Date(Number(parts[0]), Number(parts[1]) - 1, Number(parts[2]));
      } else {
        d = new Date(trimmed);
      }
      if (Number.isNaN(d.getTime())) return String(raw);
      return d.toLocaleDateString(undefined, { year: "numeric", month: "short", day: "numeric" });
    } catch (e) {
      return String(raw);
    }
  }

  function formatDateTimeValue(raw) {
    if (!raw) return "—";
    var trimmed = String(raw).trim();
    var wall = trimmed.match(/^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})(?::(\d{2}))?/);
    var d = null;
    if (/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) {
      return formatDateValue(trimmed);
    }
    if (wall && !/[zZ]|[+-]\d{2}:\d{2}$/.test(trimmed)) {
      d = new Date(
        Number(wall[1]), Number(wall[2]) - 1, Number(wall[3]),
        Number(wall[4]), Number(wall[5]), Number(wall[6] || 0)
      );
    } else {
      d = new Date(trimmed);
    }
    if (!d || Number.isNaN(d.getTime())) return trimmed;
    return d.toLocaleString(undefined, {
      year: "numeric", month: "short", day: "numeric",
      hour: "2-digit", minute: "2-digit", hour12: false
    });
  }

  function cellValue(record, apiName, schemaBundle) {
    if (window.OSTRATA.displayValue) {
      return window.OSTRATA.displayValue(record, apiName, schemaBundle && schemaBundle.schemaId);
    }
    if (apiName === "createdAt") return formatDateValue(record.createdAt);
    if (apiName === "updatedAt") return formatDateValue(record.updatedAt);
    if (apiName === "name") return record.name || "—";
    var customData = record.customData || {};
    var field = ((schemaBundle && schemaBundle.fields) || []).find(function(f) {
      return f.apiName === apiName;
    });
    if (field && field.type === "lookup") {
      var display = customData[apiName + "__display"];
      if (display != null && display !== "") return String(display);
    }
    var value = customData[apiName];
    if (value == null || value === "") return "—";
    if (field && field.type === "date") return formatDateValue(value);
    if (field && field.type === "datetime") return formatDateTimeValue(value);
    return String(value);
  }

  function buildRecordRows(records, fieldApis, schemaBundle) {
    return records.map(function(record) {
      var cells = {};
      fieldApis.forEach(function(api) {
        cells[api] = cellValue(record, api, schemaBundle);
      });
      return { id: record.id, schemaId: record.schemaId, cells: cells };
    });
  }

  function renderRowsToTbody(tbody, rows, fieldApis, schemaBundle, options) {
    options = options || {};
    var schemaId = schemaBundle.schemaId;
    var recordsById = options.recordsById || {};
    tbody.innerHTML = "";
    rows.forEach(function(row) {
      var tr = document.createElement("tr");
      var record = recordsById[row.id];
      if (!options.editable && schemaId && row.id) {
        tr.setAttribute("data-row-record", "");
        tr.setAttribute("data-record-id", row.id);
        tr.setAttribute("data-schema-id", schemaId);
        tr.setAttribute("data-row-action", "edit");
        tr.style.cursor = "pointer";
      }
      fieldApis.forEach(function(api) {
        if (options.editable && record && window.OSTRATA.buildInlineEditor) {
          tr.appendChild(
            window.OSTRATA.buildInlineEditor({
              record: record,
              schemaId: schemaId,
              fieldApi: api,
              displayValue: row.cells[api],
            }),
          );
          return;
        }
        var td = document.createElement("td");
        if (api === "name" && schemaId && row.id && window.OSTRATA.openRecordEditor) {
          var link = document.createElement("button");
          link.type = "button";
          link.className = "ostrata-record-link";
          link.setAttribute("data-edit-record", "");
          link.setAttribute("data-record-id", row.id);
          link.setAttribute("data-schema-id", schemaId);
          link.textContent = row.cells[api] || "—";
          if (row.cells[api]) link.title = row.cells[api];
          td.appendChild(link);
        } else {
          td.textContent = row.cells[api] || "—";
          if (row.cells[api]) td.title = row.cells[api];
        }
        tr.appendChild(td);
      });
      tbody.appendChild(tr);
    });
  }

  function uiLocale() {
    var seed = window.OSTRATA && window.OSTRATA.seed;
    if (seed && seed.uiLocale) return seed.uiLocale;
    return "en";
  }

  function pagerLabels() {
    if (uiLocale() === "fr") {
      return {
        pageOf: function(page, total) { return "Page " + page + " sur " + total; },
        prev: "Précédent",
        next: "Suivant",
        goTo: function(page) { return "Aller à la page " + page; },
        rows: "Lignes",
      };
    }
    return {
      pageOf: function(page, total) { return "Page " + page + " of " + total; },
      prev: "Previous",
      next: "Next",
      goTo: function(page) { return "Go to page " + page; },
      rows: "Rows",
    };
  }

  function buildPageWindow(currentPage, totalPages, siblingCount) {
    var total = Math.max(1, Math.floor(totalPages));
    var current = Math.min(Math.max(1, Math.floor(currentPage)), total);
    var siblings = siblingCount == null ? 1 : Math.max(0, Math.floor(siblingCount));
    if (total <= siblings * 2 + 5) {
      var all = [];
      for (var i = 1; i <= total; i++) all.push(i);
      return all;
    }
    var pages = {};
    pages[1] = true;
    pages[total] = true;
    for (var p = current - siblings; p <= current + siblings; p++) {
      if (p >= 1 && p <= total) pages[p] = true;
    }
    if (current <= siblings + 3) {
      for (var a = 2; a <= siblings * 2 + 3; a++) {
        if (a < total) pages[a] = true;
      }
    }
    if (current >= total - (siblings + 2)) {
      for (var b = total - (siblings * 2 + 2); b < total; b++) {
        if (b > 1) pages[b] = true;
      }
    }
    var sorted = Object.keys(pages).map(Number).sort(function(x, y) { return x - y; });
    var result = [];
    for (var i = 0; i < sorted.length; i++) {
      if (i > 0 && sorted[i] - sorted[i - 1] > 1) result.push(null);
      result.push(sorted[i]);
    }
    return result;
  }

  window.OSTRATA.buildPageWindow = buildPageWindow;

  function ensureListPager(root) {
    var existing = root.querySelector("[data-ostrata-list-pager]");
    if (existing) return existing;
    var pager = document.createElement("div");
    pager.className = "ostrata-pager";
    pager.setAttribute("data-ostrata-list-pager", "");
    root.appendChild(pager);
    return pager;
  }

  function wireListControls(root, records, fieldApis, schemaBundle, options) {
    options = options || {};
    var recordsById = {};
    records.forEach(function(record) {
      recordsById[record.id] = record;
    });
    var pageSizeAttr = parseInt(root.getAttribute("data-page-size") || "25", 10);
    var state = {
      query: "",
      sort: fieldApis[0] || "name",
      page: 1,
      pageSize: pageSizeAttr === 50 || pageSizeAttr === 100 ? pageSizeAttr : 25,
      rows: buildRecordRows(records, fieldApis, schemaBundle),
    };
    var labels = pagerLabels();
    var pager = ensureListPager(root);

    function filteredRows() {
      var filtered = state.rows.slice();
      if (state.query) {
        var q = state.query.toLowerCase();
        filtered = filtered.filter(function(row) {
          return fieldApis.some(function(api) {
            return String(row.cells[api] || "").toLowerCase().indexOf(q) >= 0;
          });
        });
      }
      filtered.sort(function(a, b) {
        var av = String(a.cells[state.sort] || "").toLowerCase();
        var bv = String(b.cells[state.sort] || "").toLowerCase();
        if (av < bv) return -1;
        if (av > bv) return 1;
        return 0;
      });
      return filtered;
    }

    function renderPager(totalMatched, totalPages) {
      pager.innerHTML = "";
      if (totalPages <= 1 && totalMatched <= 25) {
        pager.hidden = true;
        return;
      }
      pager.hidden = false;

      var sizeLabel = document.createElement("label");
      sizeLabel.className = "ostrata-pager__size";
      sizeLabel.appendChild(document.createTextNode(labels.rows + " "));
      var sizeSelect = document.createElement("select");
      sizeSelect.setAttribute("aria-label", labels.rows);
      [25, 50, 100].forEach(function(size) {
        var opt = document.createElement("option");
        opt.value = String(size);
        opt.textContent = String(size);
        if (size === state.pageSize) opt.selected = true;
        sizeSelect.appendChild(opt);
      });
      sizeSelect.addEventListener("change", function() {
        state.pageSize = Number(sizeSelect.value) || 25;
        state.page = 1;
        apply();
      });
      sizeLabel.appendChild(sizeSelect);
      pager.appendChild(sizeLabel);

      var nav = document.createElement("div");
      nav.className = "ostrata-pager__nav";
      var pageOf = document.createElement("span");
      pageOf.className = "ostrata-pager__status";
      pageOf.textContent = labels.pageOf(state.page, totalPages);
      nav.appendChild(pageOf);

      var prev = document.createElement("button");
      prev.type = "button";
      prev.className = "ostrata-btn ostrata-btn--ghost ostrata-pager__btn";
      prev.textContent = labels.prev;
      prev.disabled = state.page <= 1;
      prev.addEventListener("click", function() {
        if (state.page > 1) {
          state.page -= 1;
          apply();
        }
      });
      nav.appendChild(prev);

      var numbers = document.createElement("div");
      numbers.className = "ostrata-pager__pages";
      numbers.setAttribute("role", "navigation");
      numbers.setAttribute("aria-label", pageOf.textContent);
      buildPageWindow(state.page, totalPages).forEach(function(entry, index) {
        if (entry == null) {
          var ellipsis = document.createElement("span");
          ellipsis.className = "ostrata-pager__ellipsis";
          ellipsis.textContent = "…";
          ellipsis.setAttribute("aria-hidden", "true");
          numbers.appendChild(ellipsis);
          return;
        }
        var btn = document.createElement("button");
        btn.type = "button";
        btn.className = "ostrata-btn ostrata-pager__page" + (entry === state.page ? "" : " ostrata-btn--ghost");
        btn.textContent = String(entry);
        btn.setAttribute("aria-label", labels.goTo(entry));
        if (entry === state.page) btn.setAttribute("aria-current", "page");
        btn.addEventListener("click", function() {
          if (entry !== state.page) {
            state.page = entry;
            apply();
          }
        });
        numbers.appendChild(btn);
      });
      nav.appendChild(numbers);

      var next = document.createElement("button");
      next.type = "button";
      next.className = "ostrata-btn ostrata-btn--ghost ostrata-pager__btn";
      next.textContent = labels.next;
      next.disabled = state.page >= totalPages;
      next.addEventListener("click", function() {
        if (state.page < totalPages) {
          state.page += 1;
          apply();
        }
      });
      nav.appendChild(next);
      pager.appendChild(nav);
    }

    function apply() {
      var filtered = filteredRows();
      var totalMatched = filtered.length;
      var totalPages = Math.max(1, Math.ceil(totalMatched / state.pageSize) || 1);
      if (state.page > totalPages) state.page = totalPages;
      if (state.page < 1) state.page = 1;
      var start = (state.page - 1) * state.pageSize;
      var pageRows = filtered.slice(start, start + state.pageSize);
      var tbody = root.querySelector("tbody");
      if (tbody) {
        renderRowsToTbody(tbody, pageRows, fieldApis, schemaBundle, {
          editable: options.editable,
          recordsById: recordsById,
        });
      }
      renderPager(totalMatched, totalPages);
    }

    var searchInput = root.querySelector('input[type="search"], input[type="text"][placeholder*="earch" i]');
    if (searchInput) {
      searchInput.addEventListener("input", function() {
        state.query = searchInput.value.trim();
        state.page = 1;
        apply();
      });
    }

    var sortSelect = null;
    root.querySelectorAll("select").forEach(function(el) {
      if (!sortSelect && !el.closest("[data-ostrata-list-pager]")) sortSelect = el;
    });
    if (sortSelect) {
      if (sortSelect.options.length <= 1) {
        sortSelect.innerHTML = "";
        fieldApis.forEach(function(api) {
          var opt = document.createElement("option");
          opt.value = api;
          opt.textContent = fieldLabel(schemaBundle, api);
          sortSelect.appendChild(opt);
        });
      }
      sortSelect.addEventListener("change", function() {
        state.sort = sortSelect.value || fieldApis[0];
        state.page = 1;
        apply();
      });
      state.sort = sortSelect.value || fieldApis[0];
    }

    apply();
    return apply;
  }

  function isEditableList(el, options) {
    if (options && options.editable === true) return true;
    if (options && options.editable === false) return false;
    return el.getAttribute("data-editable") === "true";
  }

  function renderRecordList(el, schemaId, options) {
    if (!el) return;
    options = options || {};
    var editable = isEditableList(el, options);
    var schemaBundle = findSchemaBundle(schemaId, options.schemaApi || el.getAttribute("data-schema"));
    if (!schemaBundle) return noData(el, "records");
    var records = window.OSTRATA.recordsForSchema(schemaBundle.schemaId) || [];
    var existingTable = el.querySelector("table");
    var existingTbody = existingTable && existingTable.querySelector("tbody");
    var thead = existingTable && existingTable.querySelector("thead");
    var fieldApis =
      fieldApisFromThead(schemaBundle, thead) ||
      pickFieldApis(schemaBundle, options.fields || el.getAttribute("data-fields"));

    if (existingTbody) {
      if (!existingTable.classList.contains("ostrata-table")) existingTable.classList.add("ostrata-table");
      if (thead && thead.querySelectorAll("th").length === 0) {
        var headRow = document.createElement("tr");
        fieldApis.forEach(function(api) {
          var th = document.createElement("th");
          th.textContent = fieldLabel(schemaBundle, api);
          headRow.appendChild(th);
        });
        thead.innerHTML = "";
        thead.appendChild(headRow);
      }
      wireListControls(el, records, fieldApis, schemaBundle, { editable: editable });
      el.dataset.recordListRendered = "1";
      return;
    }

    clear(el);
    if (!records.length) return noData(el, schemaBundle.schemaName || "records");

    var toolbar = document.createElement("div");
    toolbar.style.cssText = "display:flex;flex-wrap:wrap;gap:8px;align-items:center;margin-bottom:12px";
    var search = document.createElement("input");
    search.type = "search";
    search.placeholder = "Search " + (schemaBundle.schemaName || "records").toLowerCase() + "…";
    search.className = "ostrata-list-search";
    search.style.cssText = "flex:1;min-width:160px;padding:8px 12px;border:1px solid var(--border-1);border-radius:var(--radius-sm);background:var(--surface-2);color:var(--fg-1);font-size:var(--text-sm)";
    var sortWrap = document.createElement("label");
    sortWrap.className = "t-label";
    sortWrap.style.display = "inline-flex";
    sortWrap.style.alignItems = "center";
    sortWrap.style.gap = "8px";
    sortWrap.appendChild(document.createTextNode("Sort by"));
    var sort = document.createElement("select");
    sort.style.cssText = "padding:6px 10px;border:1px solid var(--border-1);border-radius:var(--radius-sm);background:var(--surface-2);color:var(--fg-1);font-size:var(--text-sm)";
    fieldApis.forEach(function(api) {
      var opt = document.createElement("option");
      opt.value = api;
      opt.textContent = fieldLabel(schemaBundle, api);
      sort.appendChild(opt);
    });
    sortWrap.appendChild(sort);
    toolbar.appendChild(search);
    toolbar.appendChild(sortWrap);

    var table = document.createElement("table");
    table.className = "ostrata-table";
    var thead = document.createElement("thead");
    var headRow = document.createElement("tr");
    fieldApis.forEach(function(api) {
      var th = document.createElement("th");
      th.textContent = fieldLabel(schemaBundle, api);
      headRow.appendChild(th);
    });
    thead.appendChild(headRow);
    table.appendChild(thead);
    table.appendChild(document.createElement("tbody"));
    el.appendChild(toolbar);
    el.appendChild(table);
    wireListControls(el, records, fieldApis, schemaBundle, { editable: editable });
    el.dataset.recordListRendered = "1";
  }

  window.OSTRATA.renderRecordList = renderRecordList;

  function autoRenderDataKeyWidgets() {
    var nodes = document.querySelectorAll("[data-key]");
    nodes.forEach(function(el) {
      var rawKey = el.getAttribute("data-key");
      if (!rawKey) return;
      var key = window.OSTRATA.normalizeDatasetKey
        ? window.OSTRATA.normalizeDatasetKey(rawKey)
        : rawKey;
      if (key !== rawKey) el.setAttribute("data-key", key);
      if (
        window.OSTRATA.repairLegacyGrowthChart &&
        window.OSTRATA.repairLegacyGrowthChart(el)
      ) {
        return;
      }
      if (key.endsWith("_list") && (window.OSTRATA.datasets || {})[key]) {
        return window.OSTRATA.renderDataset(el, key);
      }
      if (!(window.OSTRATA.resolveDataset && window.OSTRATA.resolveDataset(key)) &&
          !(window.OSTRATA.datasets || {})[key]) {
        return;
      }
      var kind = el.getAttribute("data-chart") || (el.tagName === "TABLE" ? "table" : "");
      window.OSTRATA.renderDataset(el, key, kind || undefined);
    });
  }

  function autoRenderRecordLists() {
    document.querySelectorAll("[data-record-list]").forEach(function(el) {
      var schemaId = el.getAttribute("data-schema-id");
      var schemaApi = el.getAttribute("data-schema");
      renderRecordList(el, schemaId, { schemaApi: schemaApi, fields: el.getAttribute("data-fields") });
    });

    document.querySelectorAll('[data-auto-bind="record-list"]').forEach(function(el) {
      var schemaId = el.getAttribute("data-schema-id");
      if (!schemaId) return;
      renderRecordList(el, schemaId, {
        schemaApi: el.getAttribute("data-schema"),
        fields: el.getAttribute("data-fields"),
      });
    });
  }

  function autoRenderLiveViewWidgets() {
    autoRenderDataKeyWidgets();
    autoRenderRecordLists();
  }

  window.OSTRATA.refreshCharts = function() {
    autoRenderDataKeyWidgets();
  };

  window.OSTRATA.autoRenderLiveViewWidgets = autoRenderLiveViewWidgets;

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", autoRenderLiveViewWidgets);
  } else {
    autoRenderLiveViewWidgets();
  }
})();
</script>`;
}
