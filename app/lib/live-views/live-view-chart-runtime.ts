/** SVG + HTML chart renderers injected into live view iframes. */
export function buildLiveViewChartRuntimeScript(): string {
  return `<script>
(function() {
  var CHART_COLORS = [
    "var(--accent)",
    "var(--success)",
    "var(--warning)",
    "var(--danger)",
    "color-mix(in oklch, var(--accent) 60%, var(--fg-2))",
    "color-mix(in oklch, var(--success) 60%, var(--fg-2))",
    "color-mix(in oklch, var(--warning) 60%, var(--fg-2))",
    "color-mix(in oklch, var(--danger) 55%, var(--fg-2))"
  ];

  var activeChartColors = null;

  function applyChartPresentation(el) {
    activeChartColors = null;
    if (!el) return;
    var raw = el.getAttribute("data-chart-colors");
    if (raw) {
      try {
        var parsed = JSON.parse(raw);
        if (Array.isArray(parsed) && parsed.length) activeChartColors = parsed;
      } catch (e) {}
    }
    var height = el.getAttribute("data-chart-height");
    if (height) {
      el.style.minHeight = /\\d$/.test(String(height)) ? String(height) + "px" : String(height);
      el.style.setProperty("--lv-chart-min-height", el.style.minHeight);
    }
    var radial = el.getAttribute("data-chart-radial-size");
    if (radial) {
      var radialValue = /^\\d+$/.test(String(radial)) ? String(radial) + "px" : String(radial);
      el.style.setProperty("--lv-chart-radial-size", radialValue);
    }
    var sizePreset = (el.getAttribute("data-chart-size") || "").toLowerCase();
    var presetRadial = { sm: "140px", md: "180px", lg: "280px", xl: "360px", display: "420px" }[sizePreset];
    if (presetRadial) {
      el.style.setProperty("--lv-chart-radial-size", presetRadial);
    }
  }

  function clear(el) {
    if (el) el.innerHTML = "";
  }

  function noData(el, label) {
    if (!el) return;
    el.innerHTML = '<p class="ostrata-empty">No data for ' + String(label || "chart").replace(/</g, "") + "</p>";
  }

  function colorAt(i) {
    if (activeChartColors && activeChartColors.length) {
      return activeChartColors[i % activeChartColors.length];
    }
    var custom = "";
    try {
      custom = getComputedStyle(document.documentElement).getPropertyValue("--lv-chart-color-" + (i + 1)).trim();
    } catch (e) {}
    if (custom) return custom;
    return CHART_COLORS[i % CHART_COLORS.length];
  }

  function normalizeChartKind(kind) {
    var k = String(kind || "bar").toLowerCase().replace(/[\\s_]+/g, "-");
    var aliases = {
      column: "bar",
      columns: "bar",
      clustered: "bar",
      "clustered-bar": "bar",
      "clustered-column": "bar",
      doughnut: "donut",
      hbar: "horizontal",
      "bar-horizontal": "horizontal",
      "horizontal-bar": "horizontal",
      "line-chart": "line",
      "area-chart": "area",
      "pie-chart": "pie",
      "donut-chart": "donut",
      scatterplot: "scatter",
      "scatter-plot": "scatter",
      bubble: "scatter",
      "funnel-chart": "funnel",
      "waterfall-chart": "waterfall",
      "treemap-chart": "treemap",
      gauge: "gauge",
      "radial-gauge": "gauge",
      kpi: "gauge",
      stacked: "stacked-bar",
      "stacked-column": "stacked-bar"
    };
    return aliases[k] || k;
  }

  function seriesTotal(series) {
    return (series || []).reduce(function(sum, p) { return sum + (Number(p.value) || 0); }, 0);
  }

  function maxValue(series) {
    var vals = (series || []).map(function(p) { return Number(p.value) || 0; });
    return Math.max.apply(null, vals.concat([1]));
  }

  function truncateLabel(text, max) {
    var s = String(text || "");
    if (s.length <= max) return s;
    return s.slice(0, Math.max(1, max - 1)) + "…";
  }

  function wrapChart(el, innerHtml, options) {
    options = options || {};
    var wrap = document.createElement("div");
    wrap.className = "ostrata-chart-wrap";
    if (options.showTitle && options.title) {
      var heading = document.createElement("h3");
      heading.className = "ostrata-chart__title";
      heading.textContent = options.title;
      wrap.appendChild(heading);
    }
    var body = document.createElement("div");
    body.className = "ostrata-chart__body";
    body.innerHTML = innerHtml;
    wrap.appendChild(body);
    clear(el);
    el.appendChild(wrap);
  }

  function buildLegend(series, options) {
    options = options || {};
    var total = seriesTotal(series);
    var html = '<ul class="ostrata-chart__legend" role="list">';
    (series || []).forEach(function(point, i) {
      var pct = total > 0 ? Math.round((Number(point.value) || 0) / total * 100) : 0;
      var label = truncateLabel(point.name, options.labelMax || 28);
      html +=
        '<li class="ostrata-chart__legend-item" title="' + String(point.name || "").replace(/"/g, "&quot;") + '">' +
        '<span class="ostrata-chart__legend-swatch" style="background:' + colorAt(i) + '"></span>' +
        '<span class="ostrata-chart__legend-label">' + label + "</span>" +
        '<span class="ostrata-chart__legend-value">' + (point.value != null ? point.value : "0") +
        (options.showPercent ? " <span class=\\"ostrata-chart__legend-pct\\">(" + pct + "%)</span>" : "") +
        "</span></li>";
    });
    html += "</ul>";
    return html;
  }

  function shouldShowTitle(el, explicit) {
    if (explicit === true) return true;
    if (explicit === false) return false;
    return el && el.getAttribute("data-show-title") === "true";
  }

  function chartOptions(el, title) {
    return {
      title: title,
      showTitle: shouldShowTitle(el, null)
    };
  }

  function renderBarChart(el, series, title, opts) {
    opts = opts || {};
    if (!series || !series.length) return noData(el, title || "chart");
    var max = maxValue(series);
    var count = series.length;
    var rotate = count > 5 || series.some(function(p) { return String(p.name || "").length > 12; });
    var bars = "";
    var labels = "";
    series.forEach(function(point, i) {
      var h = Math.max(2, Math.round((Number(point.value) || 0) / max * 100));
      var fullName = String(point.name || "");
      bars +=
        '<div class="ostrata-chart__bar-col" style="flex:1 1 0">' +
        '<span class="ostrata-chart__bar-value" aria-hidden="true">' + (point.value != null ? point.value : "") + "</span>" +
        '<div class="ostrata-chart__bar" style="height:' + h + '%;background:' + colorAt(i) + '" title="' + fullName.replace(/"/g, "&quot;") + ": " + point.value + '"></div>' +
        "</div>";
      labels +=
        '<div class="ostrata-chart__x-label' + (rotate ? " ostrata-chart__x-label--rotated" : "") + '" title="' + fullName.replace(/"/g, "&quot;") + '">' +
        truncateLabel(fullName, rotate ? 18 : 14) +
        "</div>";
    });
    var yTicks = [0, Math.round(max * 0.5), max].map(function(v) {
      return '<span class="ostrata-chart__y-tick">' + v + "</span>";
    }).join("");
    var inner =
      '<div class="ostrata-chart__plot ostrata-chart__plot--bar">' +
      '<div class="ostrata-chart__y-axis" aria-hidden="true">' + yTicks + "</div>" +
      '<div class="ostrata-chart__bars">' + bars + "</div>" +
      "</div>" +
      '<div class="ostrata-chart__x-axis">' + labels + "</div>";
    wrapChart(el, inner, chartOptions(el, title));
  }

  function renderHorizontalBarChart(el, series, title) {
    if (!series || !series.length) return noData(el, title || "chart");
    var max = maxValue(series);
    var rows = (series || []).map(function(point, i) {
      var w = Math.max(2, Math.round((Number(point.value) || 0) / max * 100));
      var fullName = String(point.name || "");
      return (
        '<div class="ostrata-chart__hbar-row">' +
        '<div class="ostrata-chart__hbar-label" title="' + fullName.replace(/"/g, "&quot;") + '">' + truncateLabel(fullName, 24) + "</div>" +
        '<div class="ostrata-chart__hbar-track"><div class="ostrata-chart__hbar-fill" style="width:' + w + "%;background:" + colorAt(i) + '" title="' + point.value + '"></div></div>' +
        '<div class="ostrata-chart__hbar-value">' + (point.value != null ? point.value : "0") + "</div>" +
        "</div>"
      );
    }).join("");
    wrapChart(el, '<div class="ostrata-chart__plot ostrata-chart__plot--horizontal">' + rows + "</div>", chartOptions(el, title));
  }

  function renderStackedBarChart(el, series, title) {
    if (!series || !series.length) return noData(el, title || "chart");
    var total = seriesTotal(series);
    var segments = (series || []).map(function(point, i) {
      var pct = total > 0 ? (Number(point.value) || 0) / total * 100 : 0;
      if (pct <= 0) return "";
      return '<div class="ostrata-chart__stack-seg" style="width:' + pct + "%;background:" + colorAt(i) + '" title="' + String(point.name || "").replace(/"/g, "&quot;") + ": " + point.value + '"></div>';
    }).join("");
    var inner =
      '<div class="ostrata-chart__stacked-bar">' + segments + "</div>" +
      buildLegend(series, { showPercent: true, labelMax: 32 });
    wrapChart(el, inner, chartOptions(el, title));
  }

  function renderLineChart(el, series, title, filled) {
    if (!series || !series.length) return noData(el, title || "chart");
    var max = maxValue(series);
    var count = series.length;
    var w = 400;
    var h = 200;
    var pad = { l: 36, r: 12, t: 12, b: 28 };
    var plotW = w - pad.l - pad.r;
    var plotH = h - pad.t - pad.b;
    var points = series.map(function(p, i) {
      var x = pad.l + (count <= 1 ? plotW / 2 : (i / (count - 1)) * plotW);
      var y = pad.t + plotH - ((Number(p.value) || 0) / max) * plotH;
      return { x: x, y: y, name: p.name, value: p.value };
    });
    var lineD = points.map(function(p, i) { return (i === 0 ? "M" : "L") + " " + p.x.toFixed(1) + " " + p.y.toFixed(1); }).join(" ");
    var areaD = "";
    if (filled && points.length) {
      areaD = lineD + " L " + points[points.length - 1].x.toFixed(1) + " " + (pad.t + plotH) +
        " L " + points[0].x.toFixed(1) + " " + (pad.t + plotH) + " Z";
    }
    var grid = [0, 0.5, 1].map(function(t) {
      var y = pad.t + plotH * (1 - t);
      var val = Math.round(max * t);
      return '<line class="ostrata-chart__grid-line" x1="' + pad.l + '" y1="' + y + '" x2="' + (w - pad.r) + '" y2="' + y + '"/>' +
        '<text class="ostrata-chart__axis-label" x="' + (pad.l - 6) + '" y="' + (y + 3) + '" text-anchor="end">' + val + "</text>";
    }).join("");
    var dots = points.map(function(p) {
      return '<circle class="ostrata-chart__dot" cx="' + p.x + '" cy="' + p.y + '" r="3.5" fill="var(--accent)"><title>' + String(p.name || "").replace(/</g, "") + ": " + p.value + "</title></circle>";
    }).join("");
    var xLabels = points.map(function(p, i) {
      if (count > 8 && i % 2 !== 0 && i !== count - 1) return "";
      var anchor = i === 0 ? "start" : i === count - 1 ? "end" : "middle";
      return '<text class="ostrata-chart__axis-label ostrata-chart__axis-label--x" x="' + p.x + '" y="' + (h - 6) + '" text-anchor="' + anchor + '">' + truncateLabel(p.name, 10) + "</text>";
    }).join("");
    var svg =
      '<svg class="ostrata-chart__svg" viewBox="0 0 ' + w + " " + h + '" preserveAspectRatio="xMidYMid meet" role="img" aria-label="' + String(title || "chart").replace(/"/g, "") + '">' +
      grid +
      (filled ? '<path class="ostrata-chart__area" d="' + areaD + '"/>' : "") +
      '<path class="ostrata-chart__line" d="' + lineD + '" fill="none"/>' +
      dots + xLabels +
      "</svg>";
    wrapChart(el, '<div class="ostrata-chart__plot ostrata-chart__plot--line">' + svg + "</div>", chartOptions(el, title));
  }

  function polarToCartesian(cx, cy, r, angle) {
    return { x: cx + r * Math.cos(angle), y: cy + r * Math.sin(angle) };
  }

  function arcPath(cx, cy, rOuter, rInner, startAngle, endAngle) {
    var start = polarToCartesian(cx, cy, rOuter, endAngle);
    var end = polarToCartesian(cx, cy, rOuter, startAngle);
    var innerStart = polarToCartesian(cx, cy, rInner, endAngle);
    var innerEnd = polarToCartesian(cx, cy, rInner, startAngle);
    var large = endAngle - startAngle > Math.PI ? 1 : 0;
    if (rInner > 0) {
      return "M " + start.x + " " + start.y +
        " A " + rOuter + " " + rOuter + " 0 " + large + " 0 " + end.x + " " + end.y +
        " L " + innerEnd.x + " " + innerEnd.y +
        " A " + rInner + " " + rInner + " 0 " + large + " 1 " + innerStart.x + " " + innerStart.y + " Z";
    }
    return "M " + cx + " " + cy + " L " + start.x + " " + start.y +
      " A " + rOuter + " " + rOuter + " 0 " + large + " 0 " + end.x + " " + end.y + " Z";
  }

  function renderRadialChart(el, series, title, innerRadiusRatio) {
    if (!series || !series.length) return noData(el, title || "chart");
    var total = seriesTotal(series) || 1;
    var cx = 100, cy = 100, rOuter = 78, rInner = innerRadiusRatio > 0 ? rOuter * innerRadiusRatio : 0;
    var angle = -Math.PI / 2;
    var slices = "";
    (series || []).forEach(function(point, i) {
      var slice = ((Number(point.value) || 0) / total) * Math.PI * 2;
      if (slice <= 0) return;
      var end = angle + slice;
      slices += '<path d="' + arcPath(cx, cy, rOuter, rInner, angle, end) + '" fill="' + colorAt(i) + '"><title>' + String(point.name || "").replace(/</g, "") + ": " + point.value + "</title></path>";
      angle = end;
    });
    var center = "";
    if (rInner > 0) {
      center = '<text class="ostrata-chart__donut-total" x="' + cx + '" y="' + (cy + 5) + '" text-anchor="middle">' + total + "</text>";
    }
    var svg =
      '<svg class="ostrata-chart__svg ostrata-chart__svg--radial" viewBox="0 0 200 200" preserveAspectRatio="xMidYMid meet" role="img" aria-label="' + String(title || "chart").replace(/"/g, "") + '">' +
      slices + center + "</svg>";
    var inner =
      '<div class="ostrata-chart__plot ostrata-chart__plot--radial">' + svg + buildLegend(series, { showPercent: true }) + "</div>";
    wrapChart(el, inner, chartOptions(el, title));
  }

  function renderPieChart(el, series, title) {
    return renderRadialChart(el, series, title, 0);
  }

  function renderDonutChart(el, series, title) {
    return renderRadialChart(el, series, title, 0.55);
  }

  function renderFunnelChart(el, series, title) {
    if (!series || !series.length) return noData(el, title || "chart");
    var sorted = series.slice().sort(function(a, b) { return (Number(b.value) || 0) - (Number(a.value) || 0); });
    var max = maxValue(sorted);
    var rows = sorted.map(function(point, i) {
      var w = Math.max(18, Math.round((Number(point.value) || 0) / max * 100));
      return (
        '<div class="ostrata-chart__funnel-row">' +
        '<div class="ostrata-chart__funnel-bar" style="width:' + w + "%;background:" + colorAt(i) + '">' +
        '<span class="ostrata-chart__funnel-label">' + truncateLabel(point.name, 22) + "</span>" +
        '<span class="ostrata-chart__funnel-value">' + (point.value != null ? point.value : "0") + "</span>" +
        "</div></div>"
      );
    }).join("");
    wrapChart(el, '<div class="ostrata-chart__plot ostrata-chart__plot--funnel">' + rows + "</div>", chartOptions(el, title));
  }

  function renderScatterChart(el, series, title) {
    if (!series || !series.length) return noData(el, title || "chart");
    var max = maxValue(series);
    var w = 400, h = 220, pad = { l: 40, r: 16, t: 16, b: 36 };
    var plotW = w - pad.l - pad.r;
    var plotH = h - pad.t - pad.b;
    var dots = series.map(function(p, i) {
      var x = pad.l + (series.length <= 1 ? plotW / 2 : (i / (series.length - 1)) * plotW);
      var y = pad.t + plotH - ((Number(p.value) || 0) / max) * plotH;
      return '<circle class="ostrata-chart__dot" cx="' + x + '" cy="' + y + '" r="5" fill="' + colorAt(i) + '"><title>' + String(p.name || "").replace(/</g, "") + ": " + p.value + "</title></circle>";
    }).join("");
    var svg = '<svg class="ostrata-chart__svg" viewBox="0 0 ' + w + " " + h + '" preserveAspectRatio="xMidYMid meet">' + dots + "</svg>";
    wrapChart(el, '<div class="ostrata-chart__plot ostrata-chart__plot--scatter">' + svg + buildLegend(series, { labelMax: 24 }) + "</div>", chartOptions(el, title));
  }

  function renderWaterfallChart(el, series, title) {
    if (!series || !series.length) return noData(el, title || "chart");
    var running = 0;
    var max = 0;
    var steps = series.map(function(p) {
      var v = Number(p.value) || 0;
      var start = running;
      running += v;
      max = Math.max(max, running, start + v, Math.abs(v));
      return { name: p.name, value: v, start: start, end: running };
    });
    max = Math.max(max, 1);
    var bars = steps.map(function(step, i) {
      var base = Math.min(step.start, step.end);
      var height = Math.abs(step.end - step.start);
      var bottom = (base / max) * 100;
      var h = Math.max(2, (height / max) * 100);
      var color = step.value >= 0 ? colorAt(i) : "var(--danger)";
      return (
        '<div class="ostrata-chart__bar-col" style="flex:1 1 0">' +
        '<div class="ostrata-chart__waterfall-bar" style="bottom:' + bottom + "%;height:" + h + "%;background:" + color + '" title="' + String(step.name || "").replace(/"/g, "&quot;") + ": " + step.value + '"></div>' +
        '<div class="ostrata-chart__x-label" title="' + String(step.name || "").replace(/"/g, "&quot;") + '">' + truncateLabel(step.name, 12) + "</div>" +
        "</div>"
      );
    }).join("");
    wrapChart(el, '<div class="ostrata-chart__plot ostrata-chart__plot--waterfall"><div class="ostrata-chart__bars ostrata-chart__bars--waterfall">' + bars + "</div></div>", chartOptions(el, title));
  }

  function renderTreemapChart(el, series, title) {
    if (!series || !series.length) return noData(el, title || "chart");
    var total = seriesTotal(series) || 1;
    var cells = series.map(function(point, i) {
      var pct = ((Number(point.value) || 0) / total) * 100;
      if (pct <= 0) return "";
      return (
        '<div class="ostrata-chart__treemap-cell" style="flex-grow:' + (point.value || 1) + ";background:" + colorAt(i) + '" title="' + String(point.name || "").replace(/"/g, "&quot;") + ": " + point.value + '">' +
        '<span class="ostrata-chart__treemap-label">' + truncateLabel(point.name, 16) + "</span>" +
        '<span class="ostrata-chart__treemap-value">' + (point.value != null ? point.value : "0") + "</span>" +
        "</div>"
      );
    }).join("");
    wrapChart(el, '<div class="ostrata-chart__plot ostrata-chart__plot--treemap">' + cells + "</div>", chartOptions(el, title));
  }

  function renderGaugeChart(el, series, title) {
    var value = 0;
    var max = 100;
    if (series && series.length === 1) {
      value = Number(series[0].value) || 0;
      max = Math.max(value, 100);
    } else if (series && series.length > 1) {
      value = seriesTotal(series);
      max = Math.max(maxValue(series), value);
    }
    var pct = Math.min(100, Math.max(0, (value / max) * 100));
    var angle = (pct / 100) * Math.PI;
    var cx = 100, cy = 110, r = 80;
    var needle = polarToCartesian(cx, cy, r - 12, Math.PI - angle);
    var svg =
      '<svg class="ostrata-chart__svg ostrata-chart__svg--gauge" viewBox="0 0 200 130" preserveAspectRatio="xMidYMid meet">' +
      '<path class="ostrata-chart__gauge-track" d="' + arcPath(cx, cy, r, r - 14, Math.PI, 0) + '"/>' +
      '<path class="ostrata-chart__gauge-fill" d="' + arcPath(cx, cy, r, r - 14, Math.PI, Math.PI - angle) + '"/>' +
      '<line class="ostrata-chart__gauge-needle" x1="' + cx + '" y1="' + cy + '" x2="' + needle.x + '" y2="' + needle.y + '"/>' +
      '<circle class="ostrata-chart__gauge-hub" cx="' + cx + '" cy="' + cy + '" r="5"/>' +
      '<text class="ostrata-chart__gauge-value" x="' + cx + '" y="' + (cy + 28) + '" text-anchor="middle">' + value + "</text>" +
      "</svg>";
    wrapChart(el, svg, chartOptions(el, title));
  }

  function renderSeriesChart(el, series, title, chartKind) {
    applyChartPresentation(el);
    var kind = normalizeChartKind(chartKind);
    switch (kind) {
      case "donut": return renderDonutChart(el, series, title);
      case "pie": return renderPieChart(el, series, title);
      case "horizontal": return renderHorizontalBarChart(el, series, title);
      case "line": return renderLineChart(el, series, title, false);
      case "area": return renderLineChart(el, series, title, true);
      case "stacked-bar": return renderStackedBarChart(el, series, title);
      case "funnel": return renderFunnelChart(el, series, title);
      case "scatter": return renderScatterChart(el, series, title);
      case "waterfall": return renderWaterfallChart(el, series, title);
      case "treemap": return renderTreemapChart(el, series, title);
      case "gauge": return renderGaugeChart(el, series, title);
      case "bar":
      default: return renderBarChart(el, series, title);
    }
  }

  window.OSTRATA.normalizeChartKind = normalizeChartKind;
  window.OSTRATA.renderBarChart = function(el, series, title) { return renderBarChart(el, series, title); };
  window.OSTRATA.renderHorizontalBarChart = function(el, series, title) { return renderHorizontalBarChart(el, series, title); };
  window.OSTRATA.renderLineChart = function(el, series, title) { return renderLineChart(el, series, title, false); };
  window.OSTRATA.renderAreaChart = function(el, series, title) { return renderLineChart(el, series, title, true); };
  window.OSTRATA.renderPieChart = function(el, series, title) { return renderPieChart(el, series, title); };
  window.OSTRATA.renderDonutChart = function(el, series, title) { return renderDonutChart(el, series, title); };
  window.OSTRATA.renderFunnelChart = function(el, series, title) { return renderFunnelChart(el, series, title); };
  window.OSTRATA.renderScatterChart = function(el, series, title) { return renderScatterChart(el, series, title); };
  window.OSTRATA.renderWaterfallChart = function(el, series, title) { return renderWaterfallChart(el, series, title); };
  window.OSTRATA.renderTreemapChart = function(el, series, title) { return renderTreemapChart(el, series, title); };
  window.OSTRATA.renderGaugeChart = function(el, series, title) { return renderGaugeChart(el, series, title); };
  window.OSTRATA.renderStackedBarChart = function(el, series, title) { return renderStackedBarChart(el, series, title); };
  window.OSTRATA.renderSeriesChart = renderSeriesChart;
})();
</script>`;
}

/** Chart types documented for AI prompts (Power BI–style coverage). */
export const LIVE_VIEW_CHART_TYPES_DOC = `
### Chart types (\`data-chart\` on container, or 3rd arg to \`OSTRATA.renderDataset\`)

| Type | \`data-chart\` values | Best for |
|------|----------------------|----------|
| Column / bar | \`bar\` (default) | Category counts |
| Horizontal bar | \`horizontal\` | Long category labels |
| Stacked bar | \`stacked-bar\` | Part-to-whole in one bar |
| Line | \`line\` | Trends over time (\`*_by_created_date\`) |
| Area | \`area\` | Filled trend lines |
| Pie | \`pie\` | Share breakdown |
| Donut | \`donut\` | Share breakdown with center total |
| Funnel | \`funnel\` | Pipeline stages |
| Scatter | \`scatter\` | Value distribution |
| Waterfall | \`waterfall\` | Running totals |
| Treemap | \`treemap\` | Proportional blocks |
| Gauge | \`gauge\` | Single KPI / total |
| Metric card | (dataset kind \`metric\`) | \`deals_total\` etc. |
| Table | (dataset kind \`table\`) | \`deals_list\` |

**Aliases:** \`doughnut\` → donut, \`column\` → bar, \`hbar\` / \`bar-horizontal\` → horizontal, \`scatterplot\` → scatter.

### Wiring (required — empty divs do not auto-chart)

Pick \`data-chart\` values from the table above. Optional presentation attributes on the same element:
- \`data-chart-colors='["var(--accent)","var(--success)","#hex"]'\` — segment colors
- \`data-chart-height="320"\` — min height in px
- \`data-chart-radial-size="320"\` — donut/pie diameter in px (survives re-render)
- \`data-chart-size="lg|xl"\` — preset radial sizes

\`\`\`html
<h3>Deals by stage</h3>
<div class="ostrata-chart" data-key="deals_by_stage" data-chart="donut"></div>
\`\`\`

Or in script:
\`\`\`javascript
var el = document.getElementById("stage-chart");
OSTRATA.renderDataset(el, "deals_by_stage", "donut");
\`\`\`

- Put the **title in HTML** (\`<h3>\`) — do **not** use \`data-show-title\` unless you want the runtime to duplicate it.
- Use exact dataset keys from the catalog (e.g. \`deals_by_stage\`, not guessed names).
- Picklist breakdowns: \`<schema>_by_<field_api>\` (e.g. \`deals_by_stage\`).
`.trim();
