import { getLocalizedRegistryPath } from "@/lib/site/site-page-locale";
import { absoluteUrl } from "@/lib/site/site-origin";
import frMessages from "@/messages/fr.json";
import enMessages from "@/messages/en.json";

type GuideMessages = typeof frMessages.guideConversationalCrm;

function proseFromGuide(guide: GuideMessages, locale: "en" | "fr"): string {
  const lines: string[] = [];
  const pageUrl = absoluteUrl(
    getLocalizedRegistryPath("static:guideConversationalCrm", locale),
  );

  lines.push(`# ${guide.hero.h1}`);
  lines.push("");
  lines.push(guide.hero.sub);
  lines.push("");
  lines.push(`URL: ${pageUrl}`);
  lines.push(`${guide.meta.updated} · ${guide.meta.readingTime}`);
  lines.push("");

  lines.push(`## ${guide.definition.number} — ${guide.definition.title}`);
  lines.push("");
  lines.push(guide.definition.lead);
  lines.push("");
  lines.push(guide.definition.p1);
  lines.push("");
  lines.push(guide.definition.p2);
  lines.push("");
  lines.push(guide.definition.p3);
  lines.push("");

  lines.push(`## ${guide.whySmb.number} — ${guide.whySmb.title}`);
  lines.push("");
  lines.push(guide.whySmb.p1);
  lines.push("");
  lines.push(guide.whySmb.p2);
  lines.push("");
  lines.push(guide.whySmb.p3);
  lines.push("");

  lines.push(`## ${guide.demo.number} — ${guide.demo.title}`);
  lines.push("");
  lines.push(guide.demo.lead);
  lines.push("");

  lines.push(`## ${guide.comparison.number} — ${guide.comparison.title}`);
  lines.push("");
  lines.push(guide.comparison.lead);
  lines.push("");
  for (const key of ["entry", "adoption", "model", "setup", "learning", "cost"] as const) {
    const row = guide.comparison.rows[key];
    lines.push(
      `- ${row.criterion}: ${guide.comparison.colClassic} = ${row.classic}; ${guide.comparison.colConversational} = ${row.conversational}`,
    );
  }
  lines.push("");
  lines.push(guide.comparison.caveat);
  lines.push("");

  lines.push(`## ${guide.excel.number} — ${guide.excel.title}`);
  lines.push("");
  lines.push(guide.excel.p1);
  lines.push("");
  lines.push(guide.excel.p2);
  lines.push("");
  lines.push(guide.excel.p3);
  lines.push("");

  lines.push(
    `## ${guide.pricingSovereignty.number} — ${guide.pricingSovereignty.title}`,
  );
  lines.push("");
  lines.push(guide.pricingSovereignty.pricingLead);
  lines.push("");
  lines.push(guide.pricingSovereignty.sovereigntyP1);
  lines.push("");
  lines.push(guide.pricingSovereignty.sovereigntyP2);
  lines.push("");

  lines.push(`## ${guide.faq.number} — ${guide.faq.title}`);
  lines.push("");
  for (const item of guide.faq.items) {
    lines.push(`### ${item.q}`);
    lines.push("");
    lines.push(item.a);
    lines.push("");
  }

  lines.push(`## ${guide.closing.title}`);
  lines.push("");
  lines.push(guide.closing.lead);
  lines.push("");
  lines.push(`${guide.closing.tryTitle}: ${guide.closing.tryBody}`);
  lines.push("");
  lines.push(`${guide.closing.installTitle}: ${guide.closing.installBody}`);
  lines.push("");

  return lines.join("\n");
}

type AiGuideMessages = typeof frMessages.guideAiCrm;

function proseFromAiGuide(guide: AiGuideMessages, locale: "en" | "fr"): string {
  const lines: string[] = [];
  const pageUrl = absoluteUrl(
    getLocalizedRegistryPath("static:guideAiCrm", locale),
  );

  lines.push(`# ${guide.hero.h1}`);
  lines.push("");
  lines.push(guide.hero.sub);
  lines.push("");
  lines.push(`URL: ${pageUrl}`);
  lines.push(`${guide.meta.updated} · ${guide.meta.readingTime}`);
  lines.push("");

  lines.push(`## ${guide.definition.number} — ${guide.definition.title}`);
  lines.push("");
  lines.push(guide.definition.lead);
  lines.push("");
  lines.push(guide.definition.p1);
  lines.push("");
  lines.push(guide.definition.p2);
  lines.push("");
  lines.push(guide.definition.p3);
  lines.push("");

  lines.push(`## ${guide.whySmb.number} — ${guide.whySmb.title}`);
  lines.push("");
  lines.push(guide.whySmb.p1);
  lines.push("");
  lines.push(guide.whySmb.p2);
  lines.push("");
  lines.push(guide.whySmb.p3);
  lines.push("");

  lines.push(`## ${guide.demo.number} — ${guide.demo.title}`);
  lines.push("");
  lines.push(guide.demo.lead);
  lines.push("");
  lines.push(`${guide.demo.opsTitle}: ${guide.demo.opsLead}`);
  lines.push("");
  lines.push(`${guide.demo.viewsTitle}: ${guide.demo.viewsLead}`);
  lines.push("");
  lines.push(`${guide.demo.mcpTitle}: ${guide.demo.mcpLead}`);
  lines.push("");

  lines.push(`## ${guide.comparison.number} — ${guide.comparison.title}`);
  lines.push("");
  lines.push(guide.comparison.lead);
  lines.push("");
  for (const key of [
    "entry",
    "enrichment",
    "followups",
    "reporting",
    "setup",
    "cost",
  ] as const) {
    const row = guide.comparison.rows[key];
    lines.push(
      `- ${row.criterion}: ${guide.comparison.colClassic} = ${row.classic}; ${guide.comparison.colAi} = ${row.ai}`,
    );
  }
  lines.push("");
  lines.push(guide.comparison.caveat);
  lines.push("");

  lines.push(`## ${guide.choose.number} — ${guide.choose.title}`);
  lines.push("");
  lines.push(guide.choose.lead);
  lines.push("");
  for (const item of guide.choose.items) {
    lines.push(`- ${item.t}: ${item.d}`);
  }
  lines.push("");

  lines.push(
    `## ${guide.pricingSovereignty.number} — ${guide.pricingSovereignty.title}`,
  );
  lines.push("");
  lines.push(guide.pricingSovereignty.pricingLead);
  lines.push("");
  lines.push(guide.pricingSovereignty.sovereigntyP1);
  lines.push("");
  lines.push(guide.pricingSovereignty.sovereigntyP2);
  lines.push("");

  lines.push(`## ${guide.faq.number} — ${guide.faq.title}`);
  lines.push("");
  for (const item of guide.faq.items) {
    lines.push(`### ${item.q}`);
    lines.push("");
    lines.push(item.a);
    lines.push("");
  }

  lines.push(`## ${guide.closing.title}`);
  lines.push("");
  lines.push(guide.closing.lead);
  lines.push("");
  lines.push(`${guide.closing.tryTitle}: ${guide.closing.tryBody}`);
  lines.push("");
  lines.push(`${guide.closing.installTitle}: ${guide.closing.installBody}`);
  lines.push("");

  return lines.join("\n");
}

/** Full-text guide corpus for AI crawlers (llmstxt.org companion). */
export function buildLlmsFullTxtMarkdown(): string {
  const fr = proseFromGuide(frMessages.guideConversationalCrm, "fr");
  const en = proseFromGuide(enMessages.guideConversationalCrm, "en");
  const aiFr = proseFromAiGuide(frMessages.guideAiCrm, "fr");
  const aiEn = proseFromAiGuide(enMessages.guideAiCrm, "en");

  return [
    "# OSTRATA — Pillar guides (full text)",
    "",
    "> Complete text of the conversational CRM and AI CRM pillar pages for SMBs, in French and English.",
    "",
    "---",
    "",
    "## Conversational CRM — French",
    "",
    fr,
    "",
    "---",
    "",
    "## Conversational CRM — English",
    "",
    en,
    "",
    "---",
    "",
    "## AI CRM — French",
    "",
    aiFr,
    "",
    "---",
    "",
    "## AI CRM — English",
    "",
    aiEn,
    "",
  ].join("\n");
}

export function buildGuideDefinitionAndFaqForLlms(): string {
  const guide = frMessages.guideConversationalCrm;
  const aiGuide = frMessages.guideAiCrm;
  const lines: string[] = [
    "## Conversational CRM definition (FR)",
    "",
    guide.definition.lead,
    "",
    "## Conversational CRM FAQ (FR)",
    "",
  ];

  for (const item of guide.faq.items) {
    lines.push(`### ${item.q}`);
    lines.push("");
    lines.push(item.a);
    lines.push("");
  }

  lines.push("## AI CRM definition (FR)");
  lines.push("");
  lines.push(aiGuide.definition.lead);
  lines.push("");
  lines.push("## AI CRM FAQ (FR)");
  lines.push("");

  for (const item of aiGuide.faq.items) {
    lines.push(`### ${item.q}`);
    lines.push("");
    lines.push(item.a);
    lines.push("");
  }

  return lines.join("\n");
}
