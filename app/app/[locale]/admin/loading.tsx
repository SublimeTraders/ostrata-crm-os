export default function AdminLoading() {
  return (
    <div className="platform-admin-page flex flex-col gap-[length:var(--space-8)]" aria-busy="true">
      <div className="flex flex-col gap-[length:var(--space-3)]">
        <div className="h-3 w-24 animate-pulse rounded bg-[var(--bg-3)]" />
        <div className="h-8 w-64 max-w-full animate-pulse rounded bg-[var(--bg-3)]" />
        <div className="h-4 w-full max-w-xl animate-pulse rounded bg-[var(--bg-3)]" />
      </div>
      <div className="platform-admin-card h-48 animate-pulse bg-[var(--bg-2)]" />
      <div className="platform-admin-card h-64 animate-pulse bg-[var(--bg-2)]" />
    </div>
  );
}
