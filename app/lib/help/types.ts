export type HelpCodeBlock = {
  label?: string;
  language: string;
  code: string;
};

export type HelpImage = {
  src: string;
  alt: string;
};

export type HelpGuideBlock = {
  title: string;
  paragraphs?: string[];
  listItems?: string[];
  tip?: string;
  image?: HelpImage;
};

export type HelpGuideSection = {
  id: string;
  title: string;
  keywords: string[];
  paragraphs: string[];
  listItems?: string[];
  /** Structured blocks for the setup side drawer (richer than flat paragraphs). */
  guideBlocks?: HelpGuideBlock[];
  codeBlocks?: HelpCodeBlock[];
  relatedLinks?: { label: string; href: string }[];
};

export type HelpNavItem = {
  id: string;
  label: string;
  keywords: string[];
  href?: string;
  external?: boolean;
};

export type HelpNavGroup = {
  title: string;
  items: HelpNavItem[];
};

export type HelpSearchHit = {
  id: string;
  title: string;
  category: "getting-started" | "operations" | "views" | "setup" | "integrations" | "personal" | "api";
  keywords: string[];
  excerpt: string;
  href: string;
  external?: boolean;
};

export type HelpSuggestion = {
  label: string;
  text: string;
};
