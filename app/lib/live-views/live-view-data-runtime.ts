/** Data formatting helpers — injected into live view iframes. Modals live in live-view-modal-runtime. */
export function buildLiveViewDataRuntimeScript(): string {
  return `<script>
(function() {
  function findSchemaBundle(schemaId) {
    var schemas = (window.OSTRATA.seed && window.OSTRATA.seed.schemas) || [];
    return schemas.find(function(s) { return s.schemaId === schemaId; }) || null;
  }

  function fieldDef(schemaBundle, apiName) {
    if (apiName === "name") return { apiName: "name", name: "Name", type: "text" };
    if (apiName === "createdAt" || apiName === "updatedAt") return null;
    return ((schemaBundle && schemaBundle.fields) || []).find(function(f) {
      return f.apiName === apiName;
    }) || null;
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
      var parts = trimmed.split("-");
      d = new Date(Number(parts[0]), Number(parts[1]) - 1, Number(parts[2]));
      if (Number.isNaN(d.getTime())) return trimmed;
      return d.toLocaleDateString(undefined, { year: "numeric", month: "short", day: "numeric" });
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

  window.OSTRATA.displayValue = function(record, fieldApi, schemaId) {
    if (!record) return "—";
    var sid = schemaId || record.schemaId;
    var schemaBundle = findSchemaBundle(sid);
    if (fieldApi === "name") return record.name || "—";
    if (fieldApi === "createdAt") return formatDateValue(record.createdAt);
    if (fieldApi === "updatedAt") return formatDateValue(record.updatedAt);

    var field = fieldDef(schemaBundle, fieldApi);
    var customData = record.customData || {};

    if (field && field.type === "lookup") {
      var display = customData[fieldApi + "__display"];
      if (display != null && display !== "") return String(display);
    }

    if (field && field.selectOptions && field.selectOptions.length) {
      var raw = customData[fieldApi];
      var opt = field.selectOptions.find(function(o) { return o.apiName === raw; });
      if (opt) return opt.label;
    }

    var value = customData[fieldApi];
    if (value == null || value === "") return "—";
    if (field && field.type === "date") return formatDateValue(value);
    if (field && field.type === "datetime") return formatDateTimeValue(value);
    return String(value);
  };

  window.OSTRATA.recordsFor = function(schemaId) {
    return window.OSTRATA.recordsForSchema(schemaId) || [];
  };

  function csvEscape(value) {
    var text = value == null ? "" : String(value);
    // Double-escape \\n/\\r: this file is a TS template literal, so a single
    // \\n would become a real newline and break the injected regex.
    if (/[",\\n\\r]/.test(text)) {
      return '"' + text.replace(/"/g, '""') + '"';
    }
    return text;
  }

  function schemaFieldApis(schemaBundle) {
    var apis = ["name"];
    ((schemaBundle && schemaBundle.fields) || []).forEach(function(f) {
      if (!f || !f.apiName) return;
      if (f.apiName === "name") return;
      apis.push(f.apiName);
    });
    apis.push("createdAt");
    return apis;
  }

  function fieldHeader(schemaBundle, apiName) {
    if (apiName === "name") return "Name";
    if (apiName === "createdAt") return "Created";
    if (apiName === "updatedAt") return "Updated";
    var field = fieldDef(schemaBundle, apiName);
    return (field && field.name) || apiName;
  }

  function collectVisibleRecords(schemaId) {
    var byId = {};
    var all = window.OSTRATA.recordsForSchema
      ? window.OSTRATA.recordsForSchema(schemaId) || []
      : [];
    all.forEach(function(r) {
      if (r && r.id) byId[r.id] = r;
    });
    var ordered = [];
    var seen = {};
    document
      .querySelectorAll(
        "[data-record-id], [data-row-record][data-id], tr[data-id], .ostrata-kanban-card[data-record-id]",
      )
      .forEach(function(el) {
        if (!el || !el.getAttribute) return;
        // Skip nodes hidden by filters/pagination.
        if (el.closest && el.closest("[hidden], [aria-hidden='true']")) return;
        var style = window.getComputedStyle ? window.getComputedStyle(el) : null;
        if (style && (style.display === "none" || style.visibility === "hidden")) return;
        var id =
          el.getAttribute("data-record-id") ||
          el.getAttribute("data-id") ||
          "";
        var rowSchema =
          el.getAttribute("data-schema-id") ||
          (el.closest && el.closest("[data-schema-id]")
            ? el.closest("[data-schema-id]").getAttribute("data-schema-id")
            : null);
        if (rowSchema && rowSchema !== schemaId) return;
        if (!id || seen[id] || !byId[id]) return;
        seen[id] = true;
        ordered.push(byId[id]);
      });
    return ordered;
  }

  /**
   * Client-side CSV download from seeded live-view records (no bridge).
   * Prefer currently visible filtered rows when present; else all records
   * for the schema.
   */
  window.OSTRATA.exportRecordsCsv = function(spec) {
    spec = spec || {};
    var schemaId = spec.schemaId || null;
    var records = Array.isArray(spec.records) ? spec.records.slice() : null;
    if (!records) {
      if (!schemaId) {
        console.warn("[OSTRATA] exportRecordsCsv: schemaId or records required");
        return false;
      }
      var visible = collectVisibleRecords(schemaId);
      records =
        visible.length > 0
          ? visible
          : window.OSTRATA.recordsForSchema
            ? window.OSTRATA.recordsForSchema(schemaId) || []
            : [];
    }
    if (!schemaId && records[0] && records[0].schemaId) {
      schemaId = records[0].schemaId;
    }
    var schemaBundle = schemaId ? findSchemaBundle(schemaId) : null;
    var fieldApis =
      Array.isArray(spec.fieldApis) && spec.fieldApis.length
        ? spec.fieldApis
        : schemaFieldApis(schemaBundle);

    var lines = [];
    lines.push(fieldApis.map(function(api) {
      return csvEscape(fieldHeader(schemaBundle, api));
    }).join(","));

    records.forEach(function(record) {
      lines.push(
        fieldApis
          .map(function(api) {
            var value = window.OSTRATA.displayValue
              ? window.OSTRATA.displayValue(record, api, schemaId || record.schemaId)
              : "";
            if (value === "—") value = "";
            return csvEscape(value);
          })
          .join(","),
      );
    });

    // Double-escape: TS template literal would otherwise turn \\uFEFF / \\r\\n
    // into real characters and break this script.
    var csv = "\\uFEFF" + lines.join("\\r\\n");
    var stem =
      (schemaBundle && (schemaBundle.apiName || schemaBundle.schemaName)) ||
      "export";
    var filename =
      spec.filename ||
      stem.replace(/[^a-zA-Z0-9_-]+/g, "_").toLowerCase() + ".csv";

    function triggerLocalDownload() {
      var blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
      var url = URL.createObjectURL(blob);
      var link = document.createElement("a");
      link.href = url;
      link.download = filename;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      setTimeout(function() {
        URL.revokeObjectURL(url);
      }, 1000);
    }

    // Prefer in-iframe download so the click stays a user gesture (sandbox
    // includes allow-downloads). Fall back to parent only if local fails.
    var localOk = false;
    try {
      triggerLocalDownload();
      localOk = true;
    } catch (err) {
      console.warn("[OSTRATA] exportRecordsCsv local download failed", err);
    }
    if (!localOk && window.parent && window.parent !== window) {
      window.parent.postMessage(
        {
          channel: "ostrata-live-view-bridge",
          type: "download_csv",
          filename: filename,
          content: csv,
        },
        "*",
      );
    }
    if (window.OSTRATA.showToast) {
      window.OSTRATA.showToast(
        (window.OSTRATA.seed && window.OSTRATA.seed.uiLocale) === "fr"
          ? "Export CSV téléchargé"
          : "CSV export downloaded",
        "success",
      );
    }
    return true;
  };
})();
</script>`;
}
