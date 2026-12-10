export function PilotSidePanelSkeleton({ rows = 4 }: { rows?: number }) {
  return (
    <div className="pilot-side-panel-skeleton" aria-hidden>
      {Array.from({ length: rows }, (_, index) => (
        <div key={index} className="pilot-side-panel-skeleton-row" />
      ))}
    </div>
  );
}
