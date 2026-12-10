import type { UserJoinRequestView } from "@/lib/workspace/join-requests";

type JoinRequestStatusPanelProps = {
  request: UserJoinRequestView;
};

export function JoinRequestStatusPanel({ request }: JoinRequestStatusPanelProps) {
  const isPending = request.status === "pending";
  const isRejected = request.status === "rejected";

  return (
    <div
      className="rounded-[length:var(--radius-md)] border border-[var(--border-1)] bg-[var(--surface-1)] p-[length:var(--space-7)] md:p-[length:var(--space-8)]"
      role="status"
    >
      <h2 className="text-[length:var(--text-lg)] font-semibold leading-[var(--lh-snug)] text-foreground">
        {isPending ? "Join request pending" : isRejected ? "Join request not approved" : "Join request"}
      </h2>
      <p className="mt-[length:var(--space-4)] text-[length:var(--text-sm)] leading-[var(--lh-normal)] text-muted-foreground">
        {isPending ? (
          <>
            Your request to join <strong className="text-foreground">{request.organizationName}</strong>{" "}
            (<code className="font-mono text-[var(--fg-2)]">{request.workspaceSlug}</code>) is waiting for
            admin approval. You will receive an email when it is reviewed.
          </>
        ) : isRejected ? (
          <>
            Your request to join <strong className="text-foreground">{request.organizationName}</strong> was
            not approved. You can submit another request tomorrow, or create your own workspace below.
          </>
        ) : (
          <>Your request to join {request.organizationName} was approved.</>
        )}
      </p>
      {request.message ? (
        <p className="mt-[length:var(--space-3)] text-[length:var(--text-sm)] text-[var(--fg-3)]">
          Your message: {request.message}
        </p>
      ) : null}
      <p className="mt-[length:var(--space-4)] text-[length:var(--text-xs)] text-[var(--fg-4)]">
        Submitted{" "}
        {new Date(request.createdAt).toLocaleString(undefined, {
          dateStyle: "medium",
          timeStyle: "short",
        })}
      </p>
    </div>
  );
}
