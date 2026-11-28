/**
 * SINGLE SOURCE OF TRUTH for Beevo plans and prices.
 * Every page (home, /pricing, FAQ, signup) reads from here. Do not hard-code prices elsewhere.
 * There is no free plan and no free trial.
 */
export type BillingInterval = "monthly" | "annual";
export type PlanId = "starter" | "growth" | "pro";

export interface Plan {
  id: PlanId;
  name: string;
  summary: string;
  /** Prices in whole Indian rupees. */
  price: { monthly: number; annual: number };
  limits: {
    instagramAccounts: number;
    activeAutomations: number;
    /** Successful private replies per billing month. */
    successfulRepliesPerMonth: number;
  };
  extras: { dataExport: boolean; prioritySupport: boolean };
  /** Purely a layout decision — NOT a popularity claim. */
  emphasised?: boolean;
}

export const currency = { code: "INR", symbol: "₹", locale: "en-IN" } as const;

export const plans: Plan[] = [
  {
    id: "starter",
    name: "Starter",
    summary: "For one account getting started with comment-to-DM.",
    price: { monthly: 299, annual: 2990 },
    limits: { instagramAccounts: 1, activeAutomations: 5, successfulRepliesPerMonth: 1000 },
    extras: { dataExport: false, prioritySupport: false },
  },
  {
    id: "growth",
    name: "Growth",
    summary: "For busier accounts, or two Instagram profiles.",
    price: { monthly: 699, annual: 6990 },
    limits: { instagramAccounts: 2, activeAutomations: 20, successfulRepliesPerMonth: 5000 },
    extras: { dataExport: true, prioritySupport: false },
    emphasised: true,
  },
  {
    id: "pro",
    name: "Pro",
    summary: "For managers running several high-activity accounts.",
    price: { monthly: 1499, annual: 14990 },
    limits: { instagramAccounts: 5, activeAutomations: 50, successfulRepliesPerMonth: 20000 },
    extras: { dataExport: true, prioritySupport: true },
  },
];

/** Core automation features — identical on every plan. */
export const coreFeatures = [
  "Comment-to-DM for eligible Instagram posts",
  "Keyword and any-comment triggers",
  "One initial private reply per matching comment",
  "Text and supported links in your reply",
  "Publish, pause and edit automations",
  "Automation status and delivery history",
] as const;

export function formatINR(amount: number): string {
  return new Intl.NumberFormat(currency.locale, {
    style: "currency",
    currency: currency.code,
    maximumFractionDigits: 0,
  }).format(amount);
}

export function formatCount(n: number): string {
  return new Intl.NumberFormat(currency.locale).format(n);
}

/** Annual price equals 10 × monthly for every plan — derived, not hard-coded. */
export function annualSaving(plan: Plan): number {
  return plan.price.monthly * 12 - plan.price.annual;
}

export function monthsPaidOnAnnual(plan: Plan): number {
  return Math.round(plan.price.annual / plan.price.monthly);
}

export function getPlan(id: string | undefined | null): Plan | undefined {
  return plans.find((p) => p.id === id);
}
