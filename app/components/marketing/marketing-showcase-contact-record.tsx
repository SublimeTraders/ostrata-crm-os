"use client";

import type { ReactNode } from "react";
import { ChevronDown, ChevronRight, Mail, Paperclip, RefreshCw } from "lucide-react";
import { useTranslations } from "next-intl";

function FieldRow({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="pilot-record-field-row">
      <span className="pilot-record-field-label">{label}</span>
      <div className="pilot-record-field-value-wrap">{children}</div>
    </div>
  );
}

type MarketingShowcaseContactRecordProps = {
  className?: string;
};

export function MarketingShowcaseContactRecord({ className }: MarketingShowcaseContactRecordProps) {
  const t = useTranslations("featuresIndex.showcase");
  const tCard = useTranslations("operations.recordCard");

  return (
    <div className={className} aria-hidden="true">
      <div className="pilot-record-list">
        <div className="pilot-record-detail-host">
          <div className="pilot-record-detail-host-main">
            <article className="pilot-record-card pilot-record-card--expanded marketing-features-showcase-record">
              <div className="pilot-record-card-compact">
                <div className="pilot-record-card-title">
                  <span className="pilot-record-card-type">{t("objectType")}</span>
                  <span className="pilot-record-card-name">{t("contactName")}</span>
                </div>
                <span className="pilot-record-card-meta">{t("contactMeta")}</span>
                <span className="pilot-record-card-badge">{t("values.stage")}</span>
                <span className="pilot-record-card-time">{t("timeAgo")}</span>
                <div className="pilot-record-card-actions">
                  <button type="button" className="pilot-record-refresh-btn" tabIndex={-1}>
                    <RefreshCw className="pilot-record-refresh-icon" strokeWidth={2} aria-hidden />
                  </button>
                  <button type="button" className="pilot-record-write-email-btn" tabIndex={-1}>
                    <Mail className="size-3.5" strokeWidth={1.75} aria-hidden />
                  </button>
                  <button
                    type="button"
                    className="pilot-record-more-btn"
                    aria-expanded="true"
                    tabIndex={-1}
                  >
                    {tCard("more")}
                    <ChevronDown
                      className="pilot-record-more-caret pilot-record-more-caret--open"
                      strokeWidth={2}
                      aria-hidden
                    />
                  </button>
                </div>
              </div>

              <div className="pilot-record-card-expanded">
                <div className="pilot-record-field-list">
                  <FieldRow label={t("fields.email")}>
                    <span className="pilot-record-field-value">{t("values.email")}</span>
                  </FieldRow>
                  <FieldRow label={t("fields.company")}>
                    <span className="pilot-record-lookup-link">{t("values.company")}</span>
                  </FieldRow>
                  <FieldRow label={t("fields.stage")}>
                    <span className="pilot-record-field-value">{t("values.stage")}</span>
                  </FieldRow>
                  <FieldRow label={t("fields.phone")}>
                    <span className="pilot-record-field-value">{t("values.phone")}</span>
                  </FieldRow>
                  <FieldRow label={t("fields.title")}>
                    <span className="pilot-record-field-value">{t("values.title")}</span>
                  </FieldRow>
                  <FieldRow label={t("fields.source")}>
                    <span className="pilot-record-field-value">{t("values.source")}</span>
                  </FieldRow>
                </div>

                <div className="pilot-record-meta-row">
                  <div className="pilot-record-attachments-section pilot-record-attachments-section--has-files">
                    <button
                      type="button"
                      className="pilot-record-collapsible-section-toggle pilot-record-related-toggle pilot-record-attachments-toggle"
                      aria-expanded="false"
                      tabIndex={-1}
                    >
                      <span className="pilot-record-related-toggle-label">
                        <Paperclip className="size-4 shrink-0" aria-hidden />
                        {tCard("attachments")}
                        <span className="pilot-record-related-summary">{t("attachmentCount")}</span>
                      </span>
                      <ChevronDown className="pilot-record-more-caret" strokeWidth={2} aria-hidden />
                    </button>
                  </div>

                  <div className="pilot-record-related-section">
                    <button
                      type="button"
                      className="pilot-record-collapsible-section-toggle pilot-record-related-toggle"
                      aria-expanded="true"
                      tabIndex={-1}
                    >
                      <span className="pilot-record-related-toggle-label">
                        {tCard("relatedRecords")}
                      </span>
                      <ChevronDown
                        className="pilot-record-more-caret pilot-record-more-caret--open"
                        strokeWidth={2}
                        aria-hidden
                      />
                    </button>

                    <ul className="pilot-record-related-list" role="list">
                      <li>
                        <button type="button" className="pilot-record-related-link" tabIndex={-1}>
                          <span className="pilot-record-related-link-text">
                            <span className="pilot-record-related-link-title">
                              {t("related.deals")}
                            </span>
                            <span className="pilot-record-related-link-meta">
                              {t("related.dealsMeta")}
                            </span>
                          </span>
                          <span className="pilot-record-related-link-count">
                            1
                            <ChevronRight className="size-3.5" strokeWidth={2} aria-hidden />
                          </span>
                        </button>
                      </li>
                      <li>
                        <button type="button" className="pilot-record-related-link" tabIndex={-1}>
                          <span className="pilot-record-related-link-text">
                            <span className="pilot-record-related-link-title">
                              {t("related.tasks")}
                            </span>
                            <span className="pilot-record-related-link-meta">
                              {t("related.tasksMeta")}
                            </span>
                          </span>
                          <span className="pilot-record-related-link-count">
                            2
                            <ChevronRight className="size-3.5" strokeWidth={2} aria-hidden />
                          </span>
                        </button>
                      </li>
                    </ul>
                  </div>
                </div>
              </div>
            </article>
          </div>
        </div>
      </div>
    </div>
  );
}
