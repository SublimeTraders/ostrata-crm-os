import { ExternalLink } from "lucide-react";
import { useTranslations } from "next-intl";

import { Link } from "@/i18n/navigation";
import type { PilotLiveViewLinkMeta } from "@/lib/operations/types";

type Props = {
  meta: PilotLiveViewLinkMeta;
};

export function PilotLiveViewLink({ meta }: Props) {
  const t = useTranslations("operations.pilotMessage");

  return (
    <div className="mt-[length:var(--space-3)] rounded-[length:var(--radius-md)] border border-[var(--border-1)] bg-[var(--surface-2)] p-[length:var(--space-4)]">
      <p className="text-[length:var(--text-sm)] font-medium text-[var(--fg-1)]">{meta.title}</p>
      <Link
        href={{ pathname: "/dashboard/views/[id]", params: { id: meta.viewId } }}
        className="mt-[length:var(--space-2)] inline-flex items-center gap-[length:var(--space-2)] text-[length:var(--text-sm)] font-medium text-[var(--accent)] hover:underline"
      >
        <ExternalLink className="size-3.5" strokeWidth={1.5} />
        {t("openLiveView")}
      </Link>
    </div>
  );
}
