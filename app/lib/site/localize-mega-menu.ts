import type { NavMegaMenu } from "@/lib/site/nav-config";

const NAV_LABEL_KEYS: Record<
  string,
  "setup" | "features" | "useCases" | "resources" | "views"
> = {
  setup: "setup",
  views: "views",
  features: "features",
  "use-cases": "useCases",
  resources: "resources",
};

type NavLabelTranslator = (
  key: "setup" | "features" | "useCases" | "resources" | "views",
) => string;

type MenuTranslator = {
  section: (key: string) => string;
  itemTitle: (id: string) => string;
  itemDescription: (id: string) => string | undefined;
};

export function localizeMegaMenu(
  menu: NavMegaMenu,
  tNav: NavLabelTranslator,
  tMenu: MenuTranslator,
  localizeHref: (href: string) => string,
  footerTitle?: (titleKey: string) => string,
): NavMegaMenu {
  const labelKey = NAV_LABEL_KEYS[menu.id];

  return {
    ...menu,
    label: labelKey ? tNav(labelKey) : menu.label,
    sections: menu.sections.map((section) => ({
      ...section,
      label: tMenu.section(section.key),
      items: section.items.map((item) => ({
        ...item,
        href: localizeHref(item.href),
        title: tMenu.itemTitle(item.id),
        description: item.description
          ? tMenu.itemDescription(item.id) || undefined
          : undefined,
      })),
    })),
    footerAction: menu.footerAction
      ? {
          ...menu.footerAction,
          href: localizeHref(menu.footerAction.href),
          title: footerTitle
            ? footerTitle(menu.footerAction.titleKey)
            : menu.footerAction.titleKey,
        }
      : undefined,
  };
}
