/** In-iframe field editors for all CRM field types (modal + inline). */
export function buildLiveViewFieldEditorRuntimeScript(): string {
  return `<script>
(function() {
  var ADDRESS_PARTS = ["street", "street2", "city", "state", "postal_code", "country"];

  function uiLocale() {
    var seed = window.OSTRATA && window.OSTRATA.seed;
    if (seed && seed.uiLocale) return seed.uiLocale;
    var lang = (document.documentElement.lang || "").toLowerCase();
    return lang.indexOf("fr") === 0 ? "fr" : "en";
  }

  function addressLabels() {
    if (uiLocale() === "fr") {
      return {
        street: "Rue",
        street2: "Complément d'adresse",
        city: "Ville",
        state: "Région / État",
        postal_code: "Code postal",
        country: "Pays",
      };
    }
    return {
      street: "Street",
      street2: "Street 2",
      city: "City",
      state: "State / region",
      postal_code: "Postal code",
      country: "Country",
    };
  }

  function rawValue(record, apiName) {
    if (apiName === "name") return record.name || "";
    return (record.customData && record.customData[apiName]) || "";
  }

  function isReadOnlyField(field) {
    if (!field) return true;
    if (field.apiName === "createdAt" || field.apiName === "updatedAt") return true;
    if (field.type === "auto_number") return true;
    if (field.type === "ai_score" || field.type === "ai_long_text") return true;
    return false;
  }

  function isPicklist(field) {
    return !!(field.selectOptions && field.selectOptions.length);
  }

  function isCheckbox(field) {
    return field.type === "checkbox" || field.type === "boolean";
  }

  function isAddress(field) {
    return field.type === "address";
  }

  function addressKey(apiName, part) {
    return apiName + "__" + part;
  }

  function bindClearError(control, row, shell) {
    var clear = function() {
      if (window.OSTRATA.clearFieldRowError) window.OSTRATA.clearFieldRowError(row);
      if (shell && window.OSTRATA.clearFormBanner) window.OSTRATA.clearFormBanner(shell);
      if (window.OSTRATA.clearInlineControlError) window.OSTRATA.clearInlineControlError(control);
    };
    control.addEventListener("input", clear);
    control.addEventListener("change", clear);
  }

  function buildSelect(field, record, apiName) {
    var select = document.createElement("select");
    select.className = "ostrata-inline-select";
    var empty = document.createElement("option");
    empty.value = "";
    empty.textContent = "—";
    select.appendChild(empty);
    (field.selectOptions || []).forEach(function(opt) {
      var option = document.createElement("option");
      option.value = opt.apiName;
      option.textContent = opt.label;
      select.appendChild(option);
    });
    select.value = String(rawValue(record, apiName) || "");
    return select;
  }

  function inputTypeForField(field) {
    if (field.type === "number" || field.type === "currency" || field.type === "percent") return "number";
    if (field.type === "date") return "date";
    if (field.type === "datetime") return "datetime-local";
    if (field.type === "email") return "email";
    if (field.type === "url") return "url";
    if (field.type === "phone") return "tel";
    return "text";
  }

  function buildLookupControl(field, record) {
    var wrap = document.createElement("div");
    wrap.className = "ostrata-lookup-field";
    var input = document.createElement("input");
    input.type = "text";
    input.className = "ostrata-inline-input";
    input.autocomplete = "off";
    input.placeholder = "Search " + (field.name || "records").toLowerCase() + "…";
    var list = document.createElement("ul");
    list.className = "ostrata-lookup-list";
    list.hidden = true;
    var selectedId = String(rawValue(record, field.apiName) || "");
    var selectedLabel = "";
    if (record.customData && record.customData[field.apiName + "__display"]) {
      selectedLabel = String(record.customData[field.apiName + "__display"]);
    } else if (window.OSTRATA.displayValue) {
      try {
        selectedLabel = String(
          window.OSTRATA.displayValue(record, field.apiName, record.schemaId) || "",
        );
      } catch (err) {
        selectedLabel = "";
      }
    }
    if (selectedLabel === "—") selectedLabel = "";
    input.value = selectedLabel;
    var timer = null;
    var PAGE_SIZE = 5;
    var loaded = [];
    var hasMore = false;
    var loading = false;
    var activeQuery = "";

    function pick(option) {
      selectedId = option.id;
      input.value = option.name;
      list.hidden = true;
    }

    function showSpinner() {
      list.innerHTML = "";
      var li = document.createElement("li");
      li.className = "ostrata-lookup-loading";
      var spin = document.createElement("span");
      spin.className = "ostrata-lookup-spinner";
      spin.setAttribute("aria-hidden", "true");
      li.appendChild(spin);
      list.appendChild(li);
      list.hidden = false;
    }

    function appendMoreRow(spinning) {
      var li = document.createElement("li");
      li.className = spinning ? "ostrata-lookup-loading ostrata-lookup-loading--more" : "ostrata-lookup-load-more";
      if (spinning) {
        var spin = document.createElement("span");
        spin.className = "ostrata-lookup-spinner";
        spin.setAttribute("aria-hidden", "true");
        li.appendChild(spin);
      }
      list.appendChild(li);
    }

    function renderOptions(records, more, spinningMore) {
      list.innerHTML = "";
      (records || []).forEach(function(option) {
        var li = document.createElement("li");
        var btn = document.createElement("button");
        btn.type = "button";
        btn.className = "ostrata-lookup-option";
        btn.textContent = option.name || "Untitled";
        btn.addEventListener("click", function() {
          pick(option);
        });
        li.appendChild(btn);
        list.appendChild(li);
      });
      if (more) appendMoreRow(!!spinningMore);
      list.hidden = !list.children.length;
    }

    function fetchPage(query, offset, reset) {
      var targetSchemaId = field.lookupTargetSchemaId;
      if (!targetSchemaId || !window.OSTRATA.searchLookupRecords || loading) return;
      loading = true;
      activeQuery = query || "";
      if (reset) showSpinner();
      else renderOptions(loaded, true, true);
      window.OSTRATA.searchLookupRecords({
        targetSchemaId: targetSchemaId,
        query: query || "",
        limit: PAGE_SIZE,
        offset: offset,
        fieldApiName: field.apiName,
      }).then(function(data) {
        loading = false;
        var page = data && data.records ? data.records : [];
        if (reset) {
          loaded = page;
        } else {
          var seen = {};
          loaded.forEach(function(row) { seen[row.id] = true; });
          page.forEach(function(row) {
            if (!seen[row.id]) loaded.push(row);
          });
        }
        hasMore = !!(data && data.hasMore);
        renderOptions(loaded, hasMore, false);
      }).catch(function() {
        loading = false;
        if (reset) {
          list.innerHTML = "";
          list.hidden = true;
        } else {
          renderOptions(loaded, false, false);
        }
      });
    }

    (function prefetch() {
      var targetSchemaId = field.lookupTargetSchemaId;
      if (!targetSchemaId || !window.OSTRATA.searchLookupRecords) return;
      window.OSTRATA.searchLookupRecords({
        targetSchemaId: targetSchemaId,
        query: "",
        limit: PAGE_SIZE,
        offset: 0,
        fieldApiName: field.apiName,
      }).then(function(data) {
        loaded = data && data.records ? data.records : [];
        hasMore = !!(data && data.hasMore);
      }).catch(function() {});
    })();

    input.addEventListener("focus", function() {
      var q = input.value.trim();
      if (loaded.length && !q) {
        renderOptions(loaded, hasMore, false);
        return;
      }
      fetchPage(q, 0, true);
    });
    input.addEventListener("input", function() {
      selectedId = "";
      if (timer) clearTimeout(timer);
      var q = input.value.trim();
      timer = setTimeout(function() {
        fetchPage(q, 0, true);
      }, 80);
    });
    list.addEventListener("scroll", function() {
      if (!hasMore || loading) return;
      if (list.scrollTop + list.clientHeight >= list.scrollHeight - 16) {
        fetchPage(activeQuery, loaded.length, false);
      }
    });
    input.addEventListener("blur", function() {
      setTimeout(function() { list.hidden = true; }, 180);
    });

    wrap.appendChild(input);
    wrap.appendChild(list);
    return {
      element: wrap,
      collectValues: function() {
        var values = {};
        if (selectedId) values[field.apiName] = selectedId;
        else if (!field.required) values[field.apiName] = "";
        return values;
      },
      focusTarget: input,
    };
  }

  function createEditorField(spec) {
    spec = spec || {};
    var field = spec.field;
    var record = spec.record;
    var schemaId = spec.schemaId;
    var shell = spec.shell || null;
    var inline = !!spec.inline;

    if (isReadOnlyField(field)) {
      var readRow = document.createElement(inline ? "div" : "label");
      readRow.className = inline ? "ostrata-inline-readonly" : "ostrata-modal-field";
      if (!inline) {
        var readLabel = document.createElement("span");
        readLabel.className = "t-label";
        readLabel.textContent = field.name;
        readRow.appendChild(readLabel);
      }
      var readout = document.createElement("span");
      readout.className = inline ? "t-body-sm" : "t-body-sm";
      readout.textContent = window.OSTRATA.displayValue(record, field.apiName, schemaId);
      readRow.appendChild(readout);
      return {
        row: readRow,
        collectValues: function() { return {}; },
        focusTarget: null,
        readOnly: true,
      };
    }

    var row = document.createElement(inline ? "div" : "label");
    row.className = inline ? "ostrata-inline-field-wrap" : "ostrata-modal-field";
    row.setAttribute("data-field-api", field.apiName);

    if (!inline) {
      var label = document.createElement("span");
      label.className = "t-label";
      label.textContent = field.name + (field.required ? " *" : "");
      row.appendChild(label);
    }

    if (field.type === "lookup") {
      var lookup = buildLookupControl(field, record);
      row.appendChild(lookup.element);
      bindClearError(lookup.focusTarget, row, shell);
      return {
        row: row,
        collectValues: lookup.collectValues,
        focusTarget: lookup.focusTarget,
      };
    }

    if (isAddress(field)) {
      var addressWrap = document.createElement("div");
      addressWrap.className = "ostrata-address-fields";
      var parts = {};
      ADDRESS_PARTS.forEach(function(part) {
        var partRow = document.createElement("label");
        partRow.className = "ostrata-address-part";
        var partLabel = document.createElement("span");
        partLabel.className = "t-label";
        partLabel.textContent = addressLabels()[part] || part;
        var partInput = document.createElement("input");
        partInput.className = "ostrata-inline-input";
        partInput.type = part === "country" && isPicklist({ selectOptions: field.selectOptions })
          ? "text"
          : "text";
        var key = addressKey(field.apiName, part);
        partInput.value = String(rawValue(record, key) || "");
        if (part === "country" && field.selectOptions && field.selectOptions.length) {
          var countrySelect = buildSelect(
            { apiName: key, name: "Country", type: "country", selectOptions: field.selectOptions },
            record,
            key,
          );
          parts[key] = countrySelect;
          partRow.appendChild(partLabel);
          partRow.appendChild(countrySelect);
        } else {
          parts[key] = partInput;
          partRow.appendChild(partLabel);
          partRow.appendChild(partInput);
        }
        bindClearError(parts[key], row, shell);
        addressWrap.appendChild(partRow);
      });
      row.appendChild(addressWrap);
      return {
        row: row,
        collectValues: function() {
          var values = {};
          Object.keys(parts).forEach(function(key) {
            values[key] = parts[key].value;
          });
          return values;
        },
        focusTarget: parts[addressKey(field.apiName, "street")] || null,
      };
    }

    if (field.type === "text_long") {
      var textarea = document.createElement("textarea");
      textarea.className = "ostrata-inline-textarea";
      textarea.rows = 3;
      textarea.value = String(rawValue(record, field.apiName) || "");
      row.appendChild(textarea);
      bindClearError(textarea, row, shell);
      return {
        row: row,
        collectValues: function() {
          var values = {};
          values[field.apiName] = textarea.value;
          return values;
        },
        focusTarget: textarea,
      };
    }

    if (isCheckbox(field)) {
      var checkWrap = document.createElement("label");
      checkWrap.className = "ostrata-checkbox-wrap";
      var checkbox = document.createElement("input");
      checkbox.type = "checkbox";
      var stored = String(rawValue(record, field.apiName) || "").toLowerCase();
      checkbox.checked = stored === "true" || stored === "1" || stored === "yes";
      checkWrap.appendChild(checkbox);
      checkWrap.appendChild(document.createTextNode(" Yes"));
      row.appendChild(checkWrap);
      bindClearError(checkbox, row, shell);
      return {
        row: row,
        collectValues: function() {
          var values = {};
          values[field.apiName] = checkbox.checked ? "true" : "false";
          return values;
        },
        focusTarget: checkbox,
      };
    }

    var control;
    if (field.apiName === "name") {
      control = document.createElement("input");
      control.className = "ostrata-inline-input";
      control.type = "text";
      control.value = String(record.name || "");
    } else if (isPicklist(field)) {
      control = buildSelect(field, record, field.apiName);
    } else {
      control = document.createElement("input");
      control.className = "ostrata-inline-input";
      control.type = inputTypeForField(field);
      control.value = String(rawValue(record, field.apiName) || "");
    }
    row.appendChild(control);
    bindClearError(control, row, shell);
    return {
      row: row,
      collectValues: function() {
        var values = {};
        if (field.apiName === "name") values.name = control.value;
        else values[field.apiName] = control.value;
        return values;
      },
      focusTarget: control,
    };
  }

  window.OSTRATA.isReadOnlyField = isReadOnlyField;
  window.OSTRATA.createEditorField = createEditorField;
})();
</script>`;
}
