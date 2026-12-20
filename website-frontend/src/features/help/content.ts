export const HELP_SLUGS = [
  "how-it-works",
  "escrow-protection",
  "refund-policy",
  "faq",
  "verification-standards",
  "package-rules",
  "about",
  "terms",
  "privacy",
  "contact",
] as const;

export type HelpSlug = (typeof HELP_SLUGS)[number];

export const REMOVED_HELP_SLUGS = ["careers", "community"] as const;

export function isHelpSlug(value: string): value is HelpSlug {
  return (HELP_SLUGS as readonly string[]).includes(value);
}

export function isRemovedHelpSlug(value: string): boolean {
  return (REMOVED_HELP_SLUGS as readonly string[]).includes(value);
}

export interface HelpArticleSection {
  heading: string;
  body: string[];
  bullets?: string[];
}

export interface HelpArticleCTA {
  label: string;
  page: string;
  variant: "primary" | "outline";
}

export interface HelpFaqItem {
  q: string;
  a: string;
}

export interface HelpFaqGroup {
  heading: string;
  items: HelpFaqItem[];
}

export interface HelpChannelItem {
  title: string;
  value: string;
  note: string;
}

export interface HelpPageContent {
  title: string;
  subtitle?: string;
  kind: "article" | "faq" | "contact";
  updatedAt?: string;
  disclaimer?: string;
  sections?: HelpArticleSection[];
  ctas?: HelpArticleCTA[];
  groups?: HelpFaqGroup[];
  channels?: HelpChannelItem[];
  topics?: string[];
}
