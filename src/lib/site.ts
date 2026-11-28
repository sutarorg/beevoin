/**
 * Central site configuration. Only verified, owner-supplied facts belong here.
 * Anything missing is intentionally `null` and listed in docs/beevo/phase-1-handoff.md.
 */
export const site = {
  name: "Beevo",
  /** Set NEXT_PUBLIC_SITE_URL in production (e.g. https://www.example.com). */
  url: (process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3000").replace(/\/$/, ""),
  tagline: "Instagram comment-to-DM automation",
  description:
    "Beevo automatically sends one configured private Instagram reply when someone comments on your selected eligible posts. Clear plans in INR, no password sharing.",
  locale: "en_IN",
  country: "India",
  /** Not yet supplied by the owner — do not invent. */
  legalEntityName: null as string | null,
  registeredAddress: null as string | null,
  supportEmail: null as string | null,
  /** Verified social profiles only. Empty until supplied. */
  socialProfiles: [] as { label: string; href: string }[],
} as const;

export type NavLink = { label: string; href: string; description?: string };

export const primaryNav: NavLink[] = [
  { label: "Features", href: "/features" },
  { label: "How It Works", href: "/how-it-works" },
  { label: "Pricing", href: "/pricing" },
];

export const resourcesNav: NavLink[] = [
  {
    label: "Guides",
    href: "/resources",
    description: "Setup, eligibility and writing a good private reply.",
  },
  {
    label: "Blog",
    href: "/blog",
    description: "Practical thinking on comment-to-DM for creators and brands.",
  },
  {
    label: "Help Center",
    href: "/help",
    description: "Answers to account, billing and delivery questions.",
  },
];

export const footerNav: { title: string; links: NavLink[] }[] = [
  {
    title: "Product",
    links: [
      { label: "Features", href: "/features" },
      { label: "How It Works", href: "/how-it-works" },
      { label: "Pricing", href: "/pricing" },
      { label: "FAQ", href: "/faq" },
    ],
  },
  {
    title: "Resources",
    links: [
      { label: "Guides", href: "/resources" },
      { label: "Blog", href: "/blog" },
    ],
  },
  {
    title: "Company",
    links: [
      { label: "About", href: "/about" },
      { label: "Contact", href: "/contact" },
    ],
  },
  {
    title: "Support",
    links: [
      { label: "Help Center", href: "/help" },
      { label: "Log in", href: "/login" },
      { label: "Get Started", href: "/signup" },
    ],
  },
  {
    title: "Legal",
    links: [
      { label: "Privacy Policy", href: "/privacy-policy" },
      { label: "Terms of Service", href: "/terms-of-service" },
      { label: "Cancellation Policy", href: "/cancellation-policy" },
      { label: "Acceptable Use", href: "/acceptable-use-policy" },
      { label: "Cookie Policy", href: "/cookie-policy" },
    ],
  },
];
