export type SocialLinkId = "linkedin" | "x";

export type SocialLink = {
  id: SocialLinkId;
  href: string;
  labelKey: "linkedin" | "x";
};

/** Public social profiles for marketing chrome (footer). */
export const SOCIAL_LINKS: readonly SocialLink[] = [
  {
    id: "linkedin",
    href: "https://www.linkedin.com/company/127134204/",
    labelKey: "linkedin",
  },
  {
    id: "x",
    href: "https://x.com/ostrataAI",
    labelKey: "x",
  },
] as const;
