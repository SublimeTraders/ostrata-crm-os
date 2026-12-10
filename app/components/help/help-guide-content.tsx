"use client";

import { useTranslations } from "next-intl";

import type { HelpGuideBlock, HelpGuideSection } from "@/lib/help/types";
import { cn } from "@/lib/utils";

function resolveGuideBlocks(
  section: HelpGuideSection,
  overviewTitle: string,
): HelpGuideBlock[] {
  if (section.guideBlocks?.length) return section.guideBlocks;
  return [
    {
      title: overviewTitle,
      paragraphs: section.paragraphs,
      listItems: section.listItems,
    },
  ];
}

type Props = {
  section: HelpGuideSection;
  /** help-center | drawer */
  variant?: "help-center" | "drawer";
};

export function HelpGuideContent({ section, variant = "help-center" }: Props) {
  const t = useTranslations("help.guide");
  const blocks = resolveGuideBlocks(section, t("overview"));
  const whatThisPageIsFor = t("whatThisPageIsFor");
  const isDrawer = variant === "drawer";

  return (
    <>
      {blocks.map((block) => (
        <section
          key={block.title}
          className={isDrawer ? "setup-help-drawer-block" : "help-guide-block"}
        >
          <h3
            className={
              isDrawer ? "setup-help-drawer-block-title" : "help-guide-block-title"
            }
          >
            {block.title}
          </h3>
          {block.paragraphs?.map((paragraph, index) => (
            <p
              key={`${block.title}-p-${index}`}
              className={cn(
                isDrawer ? "setup-help-drawer-paragraph" : undefined,
                isDrawer &&
                  index === 0 &&
                  block.title === whatThisPageIsFor &&
                  "setup-help-drawer-lead",
              )}
            >
              {paragraph}
            </p>
          ))}
          {block.listItems?.length ? (
            <ul className={isDrawer ? "setup-help-drawer-list" : undefined}>
              {block.listItems.map((item) => (
                <li key={item}>{item}</li>
              ))}
            </ul>
          ) : null}
          {block.image ? (
            <figure className={isDrawer ? "setup-help-drawer-figure" : "help-guide-figure"}>
              <img
                src={block.image.src}
                alt={block.image.alt}
                className={isDrawer ? "setup-help-drawer-image" : "help-guide-image"}
                loading="lazy"
              />
            </figure>
          ) : null}
          {block.tip ? (
            <p className={isDrawer ? "setup-help-drawer-tip" : "help-guide-tip"}>{block.tip}</p>
          ) : null}
        </section>
      ))}
    </>
  );
}
