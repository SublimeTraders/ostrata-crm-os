/** Client-side aggregation — builds chart/table data from seeded records when catalog keys miss. */

export function buildLiveViewAnalyticsRuntimeScript(): string {
  return `<script>
(function() {
  function schemas() {
    return (window.OSTRATA.seed && window.OSTRATA.seed.schemas) || [];
  }

  function schemaPrefix(bundle) {
    var api = (bundle && bundle.apiName) || (bundle && bundle.schemaName) || "";
    return String(api)
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "_")
      .replace(/^_|_$/g, "");
  }

  function findSchemaBundle(schemaId, schemaApi) {
    var list = schemas();
    if (schemaId) {
      var byId = list.find(function(s) { return s.schemaId === schemaId; });
      if (byId) return byId;
    }
    if (schemaApi) {
      var needle = String(schemaApi).toLowerCase();
      return list.find(function(s) {
        return (
          (s.apiName && s.apiName.toLowerCase() === needle) ||
          (s.schemaName && s.schemaName.toLowerCase() === needle) ||
          (s.schemaId && s.schemaId.toLowerCase() === needle)
        );
      }) || null;
    }
    return null;
  }

  function findSchemaByPrefix(prefix) {
    var needle = String(prefix || "").toLowerCase();
    var list = schemas();
    var exact = list.find(function(s) { return schemaPrefix(s) === needle; });
    if (exact) return exact;

    function nameKey(bundle) {
      return String(bundle.schemaName || "")
        .trim()
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, "_")
        .replace(/^_|_$/g, "");
    }

    return (
      list.find(function(s) {
        var sp = schemaPrefix(s);
        var nk = nameKey(s);
        if (sp === needle || nk === needle) return true;
        if (sp + "s" === needle || needle + "s" === sp) return true;
        if (sp + "es" === needle || needle + "es" === sp) return true;
        if (nk + "s" === needle || needle + "s" === nk) return true;
        if (needle.endsWith("ies") && sp === needle.slice(0, -3) + "y") return true;
        return false;
      }) || null
    );
  }

  function fieldDef(bundle, apiName) {
    if (apiName === "name") return { apiName: "name", name: "Name", type: "text" };
    if (apiName === "createdAt") return { apiName: "createdAt", name: "Created", type: "date" };
    if (apiName === "updatedAt") return { apiName: "updatedAt", name: "Updated", type: "date" };
    return ((bundle && bundle.fields) || []).find(function(f) { return f.apiName === apiName; }) || null;
  }

  function parseDateMs(value) {
    if (!value) return null;
    var ms = new Date(value).getTime();
    return Number.isNaN(ms) ? null : ms;
  }

  function endOfDayMs(ms) {
    var d = new Date(ms);
    d.setHours(23, 59, 59, 999);
    return d.getTime();
  }

  window.OSTRATA.normalizeDatasetKey = function(key) {
    return String(key || "")
      .split("?")[0]
      .split("#")[0]
      .trim();
  };

  window.OSTRATA.filterRecordsByDateRange = function(records, from, to, fieldApi) {
    fieldApi = fieldApi || "createdAt";
    var fromMs = parseDateMs(from);
    var toMs = to ? endOfDayMs(parseDateMs(to)) : null;
    return (records || []).filter(function(record) {
      var raw =
        fieldApi === "createdAt"
          ? record.createdAt
          : fieldApi === "updatedAt"
            ? record.updatedAt
            : (record.customData || {})[fieldApi];
      var ms = parseDateMs(raw);
      if (ms == null) return false;
      if (fromMs != null && ms < fromMs) return false;
      if (toMs != null && ms > toMs) return false;
      return true;
    });
  };

  function bucketKey(date, bucket) {
    var y = date.getUTCFullYear();
    var m = String(date.getUTCMonth() + 1).padStart(2, "0");
    var d = String(date.getUTCDate()).padStart(2, "0");
    if (bucket === "day") return y + "-" + m + "-" + d;
    if (bucket === "week") {
      var jan1 = new Date(Date.UTC(y, 0, 1));
      var week = Math.ceil(((date - jan1) / 86400000 + jan1.getUTCDay() + 1) / 7);
      return y + "-W" + String(week).padStart(2, "0");
    }
    return y + "-" + m;
  }

  window.OSTRATA.buildCreatedDateSeries = function(records, options) {
    options = options || {};
    var bucket = options.bucket || "month";
    var fieldApi = options.field || "createdAt";
    var buckets = {};
    (records || []).forEach(function(record) {
      var raw =
        fieldApi === "createdAt"
          ? record.createdAt
          : fieldApi === "updatedAt"
            ? record.updatedAt
            : (record.customData || {})[fieldApi];
      var date = raw ? new Date(raw) : null;
      if (!date || Number.isNaN(date.getTime())) return;
      var key = bucketKey(date, bucket);
      buckets[key] = (buckets[key] || 0) + 1;
    });
    return Object.keys(buckets)
      .sort()
      .map(function(name) { return { name: name, value: buckets[name] }; });
  };

  window.OSTRATA.buildSeriesByField = function(schemaId, records, fieldApi) {
    var bundle = findSchemaBundle(schemaId);
    var buckets = {};
    (records || []).forEach(function(record) {
      var label = window.OSTRATA.displayValue
        ? window.OSTRATA.displayValue(record, fieldApi, schemaId)
        : (record.customData || {})[fieldApi];
      if (label == null || label === "") label = "(blank)";
      var key = String(label).toLowerCase();
      buckets[key] = buckets[key] || { name: String(label), value: 0 };
      buckets[key].value += 1;
    });
    return Object.keys(buckets)
      .map(function(k) { return buckets[k]; })
      .sort(function(a, b) { return b.value - a.value; })
      .slice(0, 24);
  };

  function buildTableDataset(bundle, records, key) {
    if (!bundle || !window.OSTRATA.renderRecordList) return null;
    var fieldApis = ["name"];
    (bundle.fields || []).slice(0, 7).forEach(function(field) {
      if (field.apiName !== "id" && fieldApis.indexOf(field.apiName) < 0) {
        fieldApis.push(field.apiName);
      }
    });
    if (fieldApis.indexOf("createdAt") < 0) fieldApis.push("createdAt");

    var columns = fieldApis.map(function(api) {
      var field = fieldDef(bundle, api);
      return { apiName: api, label: field ? field.name : api };
    });

    var rows = (records || []).map(function(record) {
      var cells = {};
      fieldApis.forEach(function(api) {
        cells[api] = window.OSTRATA.displayValue
          ? window.OSTRATA.displayValue(record, api, bundle.schemaId)
          : api === "name"
            ? record.name || "—"
            : "—";
      });
      return { id: record.id, cells: cells };
    });

    return {
      key: key,
      objectName: bundle.schemaName,
      kind: "table",
      tableColumns: columns,
      tableRows: rows,
    };
  }

  function buildDatasetFromKey(key) {
    var normalized = window.OSTRATA.normalizeDatasetKey(key);
    if (!normalized) return null;

    var totalMatch = /^(.+)_total$/.exec(normalized);
    if (totalMatch) {
      var totalBundle = findSchemaByPrefix(totalMatch[1]);
      if (!totalBundle) return null;
      var totalRecords = window.OSTRATA.recordsForSchema(totalBundle.schemaId) || [];
      return {
        key: normalized,
        objectName: totalBundle.schemaName,
        kind: "metric",
        metricValue: String(totalRecords.length),
        metricLabel: "Total " + totalBundle.schemaName,
      };
    }

    var createdMatch = /^(.+)_by_created_date$/.exec(normalized);
    if (createdMatch) {
      var createdBundle = findSchemaByPrefix(createdMatch[1]);
      if (!createdBundle) return null;
      var createdRecords = window.OSTRATA.recordsForSchema(createdBundle.schemaId) || [];
      var createdSeries = window.OSTRATA.buildCreatedDateSeries(createdRecords, { bucket: "month" });
      return {
        key: normalized,
        objectName: createdBundle.schemaName,
        kind: "series",
        series: createdSeries,
        seriesLabel: createdBundle.schemaName + " by created date",
      };
    }

    var byFieldMatch = /^(.+)_by_(.+)$/.exec(normalized);
    if (byFieldMatch) {
      var byBundle = findSchemaByPrefix(byFieldMatch[1]);
      var fieldApi = byFieldMatch[2];
      if (!byBundle) return null;
      if (fieldApi === "created_date") return buildDatasetFromKey(byFieldMatch[1] + "_by_created_date");
      var byRecords = window.OSTRATA.recordsForSchema(byBundle.schemaId) || [];
      var bySeries = window.OSTRATA.buildSeriesByField(byBundle.schemaId, byRecords, fieldApi);
      var field = fieldDef(byBundle, fieldApi);
      return {
        key: normalized,
        objectName: byBundle.schemaName,
        kind: "series",
        series: bySeries,
        seriesLabel: byBundle.schemaName + " by " + (field ? field.name : fieldApi),
      };
    }

    var listMatch = /^(.+)_(list|recent)$/.exec(normalized);
    if (listMatch) {
      var listBundle = findSchemaByPrefix(listMatch[1]);
      if (!listBundle) return null;
      var listRecords = window.OSTRATA.recordsForSchema(listBundle.schemaId) || [];
      return buildTableDataset(listBundle, listRecords, normalized);
    }

    return null;
  }

  window.OSTRATA.resolveDataset = function(key) {
    var normalized = window.OSTRATA.normalizeDatasetKey(key);
    if (!normalized) return null;
    var existing = (window.OSTRATA.datasets || {})[normalized];
    if (existing) return existing;
    return buildDatasetFromKey(normalized);
  };

  function repairLegacyGrowthChart(el) {
    if (!el || el.hasAttribute("data-live-chart")) return false;
    var rawKey = el.getAttribute("data-key");
    if (!rawKey || rawKey.indexOf("by_created_date") < 0) return false;

    var dateInputs = document.querySelectorAll('input[type="date"]');
    var normalized = window.OSTRATA.normalizeDatasetKey(rawKey);
    var prefixMatch = /^(.+)_by_created_date$/.exec(normalized);
    var bundle = null;
    if (prefixMatch) bundle = findSchemaByPrefix(prefixMatch[1]);

    if (!el.getAttribute("data-schema-id") && bundle) {
      el.setAttribute("data-schema-id", bundle.schemaId);
    }
    if (!el.getAttribute("data-chart")) el.setAttribute("data-chart", "line");

    if (dateInputs.length >= 2) {
      el.setAttribute("data-live-chart", "created_date");
      el.removeAttribute("data-key");
      if (!el.getAttribute("data-from-input") && dateInputs[0].id) {
        el.setAttribute("data-from-input", "#" + dateInputs[0].id);
      }
      if (!el.getAttribute("data-to-input") && dateInputs[1].id) {
        el.setAttribute("data-to-input", "#" + dateInputs[1].id);
      }
      window.OSTRATA.renderLiveChart(el);
      return true;
    }

    if (bundle && window.OSTRATA.resolveDataset && window.OSTRATA.resolveDataset(normalized)) {
      return false;
    }

    if (bundle) {
      el.setAttribute("data-live-chart", "created_date");
      el.removeAttribute("data-key");
      window.OSTRATA.renderLiveChart(el);
      return true;
    }

    return false;
  }

  window.OSTRATA.repairLegacyGrowthChart = repairLegacyGrowthChart;

  window.OSTRATA.renderLiveChart = function(el, options) {
    if (!el) return;
    options = options || {};
    var schemaId = options.schemaId || el.getAttribute("data-schema-id");
    var schemaApi = options.schemaApi || el.getAttribute("data-schema");
    var bundle = findSchemaBundle(schemaId, schemaApi);
    if (!bundle) {
      el.innerHTML = '<p class="ostrata-empty">Unknown schema for chart</p>';
      return;
    }

    var mode = options.mode || el.getAttribute("data-live-chart") || "created_date";
    var chartKind = options.chartKind || el.getAttribute("data-chart") || "line";
    var from = options.from;
    var to = options.to;
    if (from == null && options.fromInput) {
      var fromEl = document.querySelector(options.fromInput);
      if (fromEl) from = fromEl.value;
    }
    if (to == null && options.toInput) {
      var toEl = document.querySelector(options.toInput);
      if (toEl) to = toEl.value;
    }
    if (from == null) {
      var fromAttr = el.getAttribute("data-from-input");
      if (fromAttr) {
        var fromNode = document.querySelector(fromAttr);
        if (fromNode) from = fromNode.value;
      }
    }
    if (to == null) {
      var toAttr = el.getAttribute("data-to-input");
      if (toAttr) {
        var toNode = document.querySelector(toAttr);
        if (toNode) to = toNode.value;
      }
    }

    var records = window.OSTRATA.recordsForSchema(bundle.schemaId) || [];
    if (from || to) {
      records = window.OSTRATA.filterRecordsByDateRange(records, from, to, "createdAt");
    }

    var series = [];
    var title = bundle.schemaName;
    if (mode === "created_date" || mode === "growth" || mode === "timeline") {
      var bucket = from && to ? "day" : "month";
      series = window.OSTRATA.buildCreatedDateSeries(records, { bucket: bucket });
      title = bundle.schemaName + " growth";
    } else if (mode.indexOf("by_") === 0) {
      var fieldApi = mode.slice(3);
      series = window.OSTRATA.buildSeriesByField(bundle.schemaId, records, fieldApi);
      title = bundle.schemaName + " by " + fieldApi;
    } else {
      series = window.OSTRATA.buildSeriesByField(bundle.schemaId, records, mode);
      title = bundle.schemaName + " by " + mode;
    }

    el.classList.add("ostrata-chart");
    if (!series.length) {
      el.innerHTML = '<p class="ostrata-empty">No records in selected range</p>';
      return;
    }
    if (window.OSTRATA.renderSeriesChart) {
      window.OSTRATA.renderSeriesChart(el, series, title, chartKind);
    }
  };

  function wireLiveCharts(root) {
    (root || document).querySelectorAll("[data-live-chart]").forEach(function(el) {
      window.OSTRATA.renderLiveChart(el);
    });
    (root || document).querySelectorAll("[data-key]").forEach(function(el) {
      repairLegacyGrowthChart(el);
    });
  }

  document.addEventListener("click", function(event) {
    var target = event.target;
    if (!target || !target.closest) return;
    var btn = target.closest("[data-live-chart-update]");
    if (btn) {
      var selector = btn.getAttribute("data-live-chart-update");
      if (!selector) return;
      event.preventDefault();
      var chartEl = document.querySelector(selector);
      if (chartEl) {
        repairLegacyGrowthChart(chartEl);
        window.OSTRATA.renderLiveChart(chartEl);
      }
      return;
    }

    var actionBtn = target.closest("button");
    if (!actionBtn) return;
    var label = (actionBtn.textContent || "").toLowerCase();
    if (label.indexOf("update") < 0 && label.indexOf("apply") < 0 && label.indexOf("refresh") < 0) {
      return;
    }
    if (label.indexOf("chart") < 0 && label.indexOf("graph") < 0 && label.indexOf("view") < 0) {
      return;
    }
    document.querySelectorAll("[data-live-chart], [data-key]").forEach(function(el) {
      if (el.getAttribute("data-key") && el.getAttribute("data-key").indexOf("by_created_date") >= 0) {
        repairLegacyGrowthChart(el);
      }
      if (el.hasAttribute("data-live-chart")) {
        window.OSTRATA.renderLiveChart(el);
      }
    });
  });

  document.addEventListener("change", function(event) {
    var target = event.target;
    if (!target || !target.matches) return;
    if (!target.matches("input[type=date], input[type=datetime-local]")) return;
    document.querySelectorAll("[data-live-chart][data-auto-update=\\"true\\"]").forEach(function(el) {
      window.OSTRATA.renderLiveChart(el);
    });
  });

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", function() { wireLiveCharts(document); });
  } else {
    wireLiveCharts(document);
  }

  window.addEventListener("ostrata-render", function() { wireLiveCharts(document); });
})();
</script>`;
}
