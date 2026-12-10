/** View refresh — re-fetch records, re-run widgets, notify custom renderers. */
export function buildLiveViewRefreshRuntimeScript(): string {
  return `<script>
(function() {
  var CHANNEL = ${JSON.stringify("ostrata-live-view-bridge")};
  var refreshCallbacks = [];
  var pendingTimers = {};
  var DEBOUNCE_MS = 400;

  function runRefreshCallbacks(detail) {
    refreshCallbacks.forEach(function(fn) {
      try {
        fn(detail || {});
      } catch (err) {
        console.error("[live-view] refresh callback", err);
      }
    });
    window.dispatchEvent(new CustomEvent("ostrata-view-refreshed", { detail: detail || {} }));
    window.dispatchEvent(new Event("ostrata-render"));
  }

  window.OSTRATA.onViewRefresh = function(fn) {
    if (typeof fn === "function") refreshCallbacks.push(fn);
    return function() {
      var index = refreshCallbacks.indexOf(fn);
      if (index >= 0) refreshCallbacks.splice(index, 1);
    };
  };

  window.OSTRATA.refreshView = function(options) {
    options = options || {};
    var schemaId = options.schemaId;
    var schemas = (window.OSTRATA.seed && window.OSTRATA.seed.schemas) || [];
    var targets = schemaId
      ? schemas.filter(function(s) { return s.schemaId === schemaId; })
      : schemas.slice();

    if (!targets.length) {
      runRefreshCallbacks({ schemaId: schemaId, refreshed: true });
      return Promise.resolve();
    }

    return Promise.all(
      targets.map(function(bundle) {
        return window.OSTRATA.fetchRecords({ schemaId: bundle.schemaId, limit: 100 });
      }),
    ).then(function(results) {
      results.forEach(function(data, index) {
        if (!data || !Array.isArray(data.records)) return;
        if (window.OSTRATA.replaceSchemaRecords) {
          window.OSTRATA.replaceSchemaRecords(targets[index].schemaId, data.records);
        }
      });
      if (window.OSTRATA.refreshRecordWidgets) {
        window.OSTRATA.refreshRecordWidgets(schemaId || undefined);
      }
      runRefreshCallbacks({ schemaId: schemaId, refreshed: true });
    }).catch(function(err) {
      console.error("[live-view] refreshView", err);
    });
  };

  window.OSTRATA.scheduleRefresh = function(schemaId) {
    var key = schemaId || "__all__";
    if (pendingTimers[key]) clearTimeout(pendingTimers[key]);
    pendingTimers[key] = setTimeout(function() {
      delete pendingTimers[key];
      window.OSTRATA.refreshView({ schemaId: schemaId });
    }, DEBOUNCE_MS);
  };

  window.OSTRATA.refreshSchemaRecords = function(schemaId) {
    return window.OSTRATA.refreshView({ schemaId: schemaId });
  };

  window.addEventListener("message", function(event) {
    var msg = event.data;
    if (!msg || msg.channel !== CHANNEL) return;
    if (msg.type !== "live_view_refresh") return;
    window.OSTRATA.refreshView({}).then(function() {
      window.parent.postMessage({ channel: CHANNEL, type: "live_view_refresh_done" }, "*");
    });
  });
})();
</script>`;
}
