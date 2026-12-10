"use client";

import type { ComponentProps, ReactNode } from "react";

import type { AppLocale } from "@/i18n/config";
import { Link } from "@/i18n/navigation";

import type { NavMegaMenu } from "@/lib/site/nav-config";
import { cn } from "@/lib/utils";

function MegaMenuLink({
  href,
  className,
  onClick,
  external,
  disabled,
  disabledReason,
  locale,
  children,
}: {
  href: string;
  className: string;
  onClick: () => void;
  external?: boolean;
  disabled?: boolean;
  disabledReason?: string;
  locale?: AppLocale;
  children: ReactNode;
}) {
  if (disabled) {
    return (
      <span
        className={cn(className, "nav-mega-item--disabled")}
        aria-disabled="true"
        title={disabledReason}
      >
        {children}
      </span>
    );
  }

  if (external) {
    return (
      <a
        href={href}
        className={className}
        onClick={onClick}
        target="_blank"
        rel="noopener noreferrer"
      >
        {children}
      </a>
    );
  }

  if (href.startsWith("/dashboard") || href.startsWith("/admin")) {
    return (
      <Link
        href={href as ComponentProps<typeof Link>["href"]}
        locale={locale}
        className={className}
        onClick={onClick}
      >
        {children}
      </Link>
    );
  }

  return (
    <a href={href} className={className} onClick={onClick}>
      {children}
    </a>
  );
}

type Props = {
  menu: NavMegaMenu;
  onNavigate: () => void;
  /** Pixel offset from nav left for single-column menus (align under trigger). */
  alignLeft?: number | null;
  linkLocale?: AppLocale;
};

export function SiteNavMegaPanel({
  menu,
  onNavigate,
  alignLeft = null,
  linkLocale,
}: Props) {
  const narrow = menu.sections.length === 1;

  return (
    <div
      className={cn("nav-mega-panel", narrow && "nav-mega-panel--narrow")}
      role="region"
      aria-label={`${menu.label} menu`}
      style={
        narrow
          ? alignLeft != null
            ? { left: alignLeft, right: "auto" }
            : { visibility: "hidden" }
          : undefined
      }
    >
      <div className="nav-mega-panel-inner" data-theme="dark">
        <div className="nav-mega-columns">
          {menu.sections.map((section) => (
            <div
              key={section.label}
              className={cn(
                "nav-mega-column",
                section.compact && "nav-mega-column--compact",
              )}
            >
              <p className="nav-mega-column-label">{section.label}</p>
              <ul className="nav-mega-list">
                {section.items.map((item) => {
                  const Icon = item.icon;
                  return (
                    <li key={item.id}>
                      <MegaMenuLink
                        href={item.href}
                        className="nav-mega-item"
                        onClick={onNavigate}
                        external={item.external}
                        disabled={item.disabled}
                        disabledReason={item.disabledReason}
                        locale={linkLocale}
                      >
                        <span className="nav-mega-item-icon" aria-hidden>
                          <Icon width={13} height={13} strokeWidth={1.75} />
                        </span>
                        <span className="nav-mega-item-text">
                          <span className="nav-mega-item-title">{item.title}</span>
                          {item.description ? (
                            <span className="nav-mega-item-desc">{item.description}</span>
                          ) : null}
                        </span>
                      </MegaMenuLink>
                    </li>
                  );
                })}
              </ul>
            </div>
          ))}
        </div>
        {menu.footerAction ? (
          <div className="nav-mega-footer">
            <MegaMenuLink
              href={menu.footerAction.href}
              className="nav-mega-footer-link"
              onClick={onNavigate}
              locale={linkLocale}
            >
              {menu.footerAction.title ?? menu.footerAction.titleKey}
            </MegaMenuLink>
          </div>
        ) : null}
      </div>
    </div>
  );
}

type MobileMegaSectionProps = {
  menu: NavMegaMenu;
  expanded: boolean;
  onToggle: () => void;
  onNavigate: () => void;
  linkLocale?: AppLocale;
};

export function SiteNavMobileMegaSection({
  menu,
  expanded,
  onToggle,
  onNavigate,
  linkLocale,
}: MobileMegaSectionProps) {
  return (
    <div className="nav-mobile-mega">
      <button
        type="button"
        className={cn("nav-mobile-mega-trigger", expanded && "nav-mobile-mega-trigger--open")}
        aria-expanded={expanded}
        onClick={onToggle}
      >
        {menu.label}
      </button>
      {expanded ? (
        <div className="nav-mobile-mega-body">
          {menu.sections.map((section) => (
            <div key={section.label} className="nav-mobile-mega-group">
              <p className="nav-mobile-mega-label">{section.label}</p>
              {section.items.map((item) => (
                <MegaMenuLink
                  key={item.id}
                  href={item.href}
                  className="nav-mobile-link nav-mobile-link--nested"
                  onClick={onNavigate}
                  external={item.external}
                  disabled={item.disabled}
                  disabledReason={item.disabledReason}
                  locale={linkLocale}
                >
                  {item.title}
                </MegaMenuLink>
              ))}
            </div>
          ))}
        </div>
      ) : null}
      {menu.footerAction ? (
        <MegaMenuLink
          href={menu.footerAction.href}
          className="nav-mobile-link nav-mobile-mega-footer"
          onClick={onNavigate}
          locale={linkLocale}
        >
          {menu.footerAction.title ?? menu.footerAction.titleKey}
        </MegaMenuLink>
      ) : null}
    </div>
  );
}
