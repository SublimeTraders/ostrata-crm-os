"use client";

import { useLocale } from "next-intl";

import { OperationsHelpLink } from "@/components/help/setup-help-panel";
import type { AppLocale } from "@/i18n/config";
import { getPilotEmptyStateCopy } from "@/lib/operations/pilot-empty-state-locale";
import { getSlashCommands } from "@/lib/operations/slash-commands";

type Props = {
  pilotName: string;
  onPick: (text: string) => void;
};

export function PilotEmptyState({ pilotName, onPick }: Props) {
  const locale = useLocale() as AppLocale;
  const copy = getPilotEmptyStateCopy(locale);
  const slashCommands = getSlashCommands(locale);
  const lead = copy.lead.replace("{pilotName}", pilotName);

  return (
    <div className="pilot-empty">
      <p className="pilot-empty-lead">{lead}</p>

      <div className="pilot-empty-section">
        <p className="t-label-caps">{copy.tryAsking}</p>
        <ul className="pilot-suggestion-list">
          {copy.suggestions.map((item) => (
            <li key={item.label}>
              <button
                type="button"
                className="pilot-suggestion"
                onClick={() => onPick(item.text)}
              >
                <span className="pilot-suggestion-label">{item.label}</span>
                <span className="pilot-suggestion-text">{item.text}</span>
              </button>
            </li>
          ))}
        </ul>
      </div>

      <div className="pilot-empty-section">
        <p className="t-label-caps">{copy.commands}</p>
        <ul className="pilot-command-grid">
          {slashCommands.map((cmd) => (
            <li key={cmd.id}>
              <button
                type="button"
                className="pilot-command-card"
                onClick={() => onPick(`/${cmd.name} `)}
              >
                <span className="pilot-command-card-cmd">/{cmd.name}</span>
                <span className="pilot-command-card-desc">{cmd.description}</span>
              </button>
            </li>
          ))}
        </ul>
      </div>

      <p className="pilot-empty-footer mt-[length:var(--space-4)] text-center">
        <OperationsHelpLink />
      </p>
    </div>
  );
}
