/** Final boot pass — ensures widgets render on first iframe load without manual refresh. */
export function buildLiveViewBootRuntimeScript(): string {
  return `<script>
(function() {
  var CHANNEL = ${JSON.stringify("ostrata-live-view-bridge")};

  function bootLiveView() {
    if (!window.OSTRATA) return;
    try {
      document.documentElement.classList.remove("ostrata-record-panel-open");
      document.body.classList.remove("ostrata-record-panel-open");
      if (window.OSTRATA.closeModal) {
        window.OSTRATA.closeModal();
      }
      if (window.OSTRATA.autoRenderLiveViewWidgets) {
        window.OSTRATA.autoRenderLiveViewWidgets();
      }
      if (window.OSTRATA.refreshRecordWidgets) {
        window.OSTRATA.refreshRecordWidgets();
      }
      document.querySelectorAll("[data-live-chart]").forEach(function(el) {
        if (window.OSTRATA.repairLegacyGrowthChart) {
          window.OSTRATA.repairLegacyGrowthChart(el);
        }
        if (window.OSTRATA.renderLiveChart) {
          window.OSTRATA.renderLiveChart(el);
        }
      });
      window.dispatchEvent(new Event("ostrata-render"));
    } catch (err) {
      console.error("[live-view] boot", err);
    }
  }

  window.OSTRATA.bootView = bootLiveView;

  function scheduleBoot() {
    bootLiveView();
    setTimeout(bootLiveView, 0);
    setTimeout(bootLiveView, 120);
    setTimeout(bootLiveView, 500);
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", scheduleBoot);
  } else {
    scheduleBoot();
  }
  window.addEventListener("load", bootLiveView);

  window.addEventListener("message", function(event) {
    var msg = event.data;
    if (!msg || msg.channel !== CHANNEL) return;
    if (msg.type === "live_view_boot") {
      bootLiveView();
    }
  });
})();
</script>`;
}
