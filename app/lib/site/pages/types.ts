export type MarketingPageType = "feature" | "use-case" | "vertical";

export type PilotDemoExample = {
  prompt: string;
  tool: string;
  response: string;
  showContactCards?: boolean;
};

export type MarketingSectionIconId =
  | "workflow"
  | "commands"
  | "thread"
  | "schema"
  | "shield"
  | "chart"
  | "pin"
  | "objects"
  | "link"
  | "google"
  | "users"
  | "pipeline"
  | "phone"
  | "calendar"
  | "handshake"
  | "target"
  | "rocket"
  | "store";

export type MarketingPageMetric = {
  value: string;
  label: string;
  hint?: string;
};

export type MarketingPageImage = {
  src: string;
  alt: string;
};

export type MarketingPageSection = {
  title: string;
  subtitle?: string;
  icon?: MarketingSectionIconId;
  body: string;
  bullets?: string[];
  image?: MarketingPageImage;
};

export type MarketingPageHighlight = {
  title: string;
  description: string;
};

export type MarketingPageFaq = {
  question: string;
  answer: string;
};

export type MarketingRelatedLink = {
  label: string;
  href: string;
};

export type MarketingPageContent = {
  type: MarketingPageType;
  slug: string;
  kicker: string;
  headline: string;
  lede: string;
  storyTitle?: string;
  storySubtitle?: string;
  metrics?: MarketingPageMetric[];
  intro?: string[];
  highlights?: MarketingPageHighlight[];
  sections: MarketingPageSection[];
  pilotDemo: PilotDemoExample;
  faqs?: MarketingPageFaq[];
  relatedLinks?: MarketingRelatedLink[];
  productRefs: string[];
};
