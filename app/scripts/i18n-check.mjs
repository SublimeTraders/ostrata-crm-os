/**
 * Compare en/fr message catalogs and marketing slug coverage.
 *
 * Usage (from ostrata/):
 *   npm run i18n:check          # CI gate — exits 1 on missing fr keys or slug gaps
 *   npm run i18n:report         # same checks, verbose output, always exits 0
 */

import { readFileSync } from "node:fs";
import { resolve } from "node:path";

const ROOT = resolve(process.cwd());
const REPORT_MODE = process.argv.includes("--report");

const MARKETING_TYPES = ["feature", "use-case", "vertical"];
const MARKETING_TYPE_TO_SECTION = {
  feature: "features",
  "use-case": "use-cases",
  vertical: "verticals",
};

function readJson(relativePath) {
  const absolutePath = resolve(ROOT, relativePath);
  return JSON.parse(readFileSync(absolutePath, "utf8"));
}

function collectLeafKeys(value, prefix = "") {
  const keys = [];

  if (value === null || typeof value !== "object" || Array.isArray(value)) {
    if (prefix) keys.push(prefix);
    return keys;
  }

  for (const [key, child] of Object.entries(value)) {
    const path = prefix ? `${prefix}.${key}` : key;
    if (child !== null && typeof child === "object" && !Array.isArray(child)) {
      keys.push(...collectLeafKeys(child, path));
    } else {
      keys.push(path);
    }
  }

  return keys;
}

function diffKeys(sourceKeys, targetKeys) {
  const targetSet = new Set(targetKeys);
  return sourceKeys.filter((key) => !targetSet.has(key)).sort();
}

function parseMarketingSlugMap(fileContent) {
  const entryPattern =
    /(?:"([^"]+)"|([a-z][\w-]*)):\s*\{\s*en:\s*\{\s*section:\s*(?:"([^"]+)"|null),\s*slug:\s*"([^"]*)"\s*\},\s*fr:\s*\{\s*section:\s*(?:"([^"]+)"|null),\s*slug:\s*"([^"]*)"\s*\}/g;

  const map = {};

  for (const match of fileContent.matchAll(entryPattern)) {
    const key = match[1] ?? match[2];
    map[key] = {
      en: { section: match[3] ?? null, slug: match[4] },
      fr: { section: match[5] ?? null, slug: match[6] },
    };
  }

  return map;
}

function listMarketingCanonicalKeys(type, slugMap) {
  const section = MARKETING_TYPE_TO_SECTION[type];
  return Object.entries(slugMap)
    .filter(([, entry]) => entry.en.section === section)
    .map(([key]) => key)
    .sort();
}

function checkMarketingSlugs(slugMap) {
  const issues = [];

  for (const type of MARKETING_TYPES) {
    const keys = listMarketingCanonicalKeys(type, slugMap);

    for (const key of keys) {
      const entry = slugMap[key];
      if (!entry) {
        issues.push({
          type,
          key,
          problem: "missing MARKETING_SLUG_MAP entry",
        });
        continue;
      }

      for (const locale of ["en", "fr"]) {
        const localeEntry = entry[locale];
        if (!localeEntry) {
          issues.push({
            type,
            key,
            problem: `missing ${locale} locale entry`,
          });
          continue;
        }

        if (!localeEntry.slug?.trim()) {
          issues.push({
            type,
            key,
            problem: `missing ${locale} slug`,
          });
        }
      }
    }
  }

  return issues;
}

function collectMarketingContentKeys(source) {
  const keys = new Set();
  const pattern = /^\s{2}(?:"([^"]+)"|([a-z][\w-]+)):\s/gm;

  for (const match of source.matchAll(pattern)) {
    keys.add(match[1] ?? match[2]);
  }

  return keys;
}

function checkSeoMarketingContent(slugMap) {
  const featuresRich = readFileSync(
    resolve(ROOT, "lib/site/pages/content/features-rich.ts"),
    "utf8",
  );
  const useCasesRich = readFileSync(
    resolve(ROOT, "lib/site/pages/content/use-cases-rich.ts"),
    "utf8",
  );
  const verticalsRich = readFileSync(
    resolve(ROOT, "lib/site/pages/content/verticals-rich.ts"),
    "utf8",
  );
  const newMarketing = readFileSync(
    resolve(ROOT, "lib/site/pages/content/new-marketing-content.ts"),
    "utf8",
  );

  const contentByType = {
    feature: new Set([
      ...collectMarketingContentKeys(featuresRich),
      ...collectMarketingContentKeys(newMarketing),
    ]),
    "use-case": new Set([
      ...collectMarketingContentKeys(useCasesRich),
      ...collectMarketingContentKeys(newMarketing),
    ]),
    vertical: collectMarketingContentKeys(verticalsRich),
  };

  const registrySource = readFileSync(
    resolve(ROOT, "lib/site/site-page-registry.ts"),
    "utf8",
  );
  const registryPaths = new Set(
    [...registrySource.matchAll(/path: "(\/[^"]+)"/g)].map((match) => match[1]),
  );

  const sectionPaths = {
    feature: "features",
    "use-case": "use-cases",
    vertical: "verticals",
  };

  const issues = [];

  for (const type of MARKETING_TYPES) {
    for (const key of listMarketingCanonicalKeys(type, slugMap)) {
      if (!contentByType[type].has(key)) {
        issues.push({
          type,
          key,
          problem: "missing marketing page content for SEO registry",
        });
        continue;
      }

      const entry = slugMap[key];
      const expectedPath = `/${sectionPaths[type]}/${entry.en.slug}`;
      if (!registryPaths.has(expectedPath) && !registrySource.includes("appendMissingMarketingRegistryEntries")) {
        issues.push({
          type,
          key,
          problem: `missing explicit registry path ${expectedPath}`,
        });
      }
    }
  }

  if (!registryPaths.has("/features")) {
    issues.push({
      type: "static",
      key: "featuresIndex",
      problem: "missing registry path /features",
    });
  }

  return issues;
}

function printSection(title) {
  console.log(`\n${title}`);
  console.log("-".repeat(title.length));
}

function main() {
  const en = readJson("messages/en.json");
  const fr = readJson("messages/fr.json");

  const enKeys = collectLeafKeys(en).sort();
  const frKeys = collectLeafKeys(fr).sort();

  const missingInFr = diffKeys(enKeys, frKeys);
  const extraInFr = diffKeys(frKeys, enKeys);

  const marketingSource = readFileSync(
    resolve(ROOT, "lib/i18n/marketing-slugs.ts"),
    "utf8",
  );
  const slugMap = parseMarketingSlugMap(marketingSource);
  const slugIssues = checkMarketingSlugs(slugMap);
  const seoIssues = checkSeoMarketingContent(slugMap);

  const hasFailures =
    missingInFr.length > 0 || slugIssues.length > 0 || seoIssues.length > 0;

  if (REPORT_MODE) {
    printSection("i18n report");
    console.log(`English message keys: ${enKeys.length}`);
    console.log(`French message keys:  ${frKeys.length}`);
    console.log(`Marketing slug entries parsed: ${Object.keys(slugMap).length}`);
  } else {
    printSection("i18n check");
  }

  printSection("Message keys missing in messages/fr.json");
  if (missingInFr.length === 0) {
    console.log("None — fr.json covers all en.json keys.");
  } else {
    for (const key of missingInFr) {
      console.log(`  - ${key}`);
    }
  }

  if (REPORT_MODE) {
    printSection("Message keys only in messages/fr.json");
    if (extraInFr.length === 0) {
      console.log("None.");
    } else {
      for (const key of extraInFr) {
        console.log(`  - ${key}`);
      }
    }
  }

  printSection("Marketing slug coverage (marketing-slugs.ts)");
  if (slugIssues.length === 0) {
    console.log("All canonical keys have en + fr slugs for each marketing type.");
  } else {
    for (const issue of slugIssues) {
      console.log(`  - [${issue.type}] ${issue.key}: ${issue.problem}`);
    }
  }

  printSection("SEO registry coverage (site-page-registry.ts)");
  if (seoIssues.length === 0) {
    console.log("All marketing pages are covered for platform SEO editing.");
  } else {
    for (const issue of seoIssues) {
      console.log(`  - [${issue.type}] ${issue.key}: ${issue.problem}`);
    }
  }

  if (REPORT_MODE) {
    printSection("Marketing canonical keys by type");
    for (const type of MARKETING_TYPES) {
      const keys = listMarketingCanonicalKeys(type, slugMap);
      console.log(`${type}: ${keys.join(", ") || "(none)"}`);
    }
  }

  if (hasFailures) {
    if (REPORT_MODE) {
      console.log("\nReport complete — issues found (exit 0 in report mode).");
      process.exit(0);
    }

    console.error("\ni18n check failed.");
    process.exit(1);
  }

  console.log("\ni18n check passed.");
  process.exit(0);
}

main();
