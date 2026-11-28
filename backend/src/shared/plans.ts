/**
 * Server-side plan configuration — the ONLY place the API reads prices and limits from.
 * Must equal the frontend's src/content/pricing.ts (enforced by test/unit/shared-parity.test.ts).
 * No free plan, no trial. Core features are identical on every plan; plans differ only in limits and extras.
 */
export type PlanId = "starter" | "growth" | "pro";
export type BillingInterval = "monthly" | "annual";

export interface Entitlements {
  instagramAccounts: number;
  activeAutomations: number;
  successfulRepliesPerMonth: number;
  dataExport: boolean;
  prioritySupport: boolean;
}

export interface PlanConfig {
  id: PlanId;
  name: string;
  /** Whole rupees. */
  prices: { monthly: number; annual: number };
  entitlements: Entitlements;
}

export const PLANS: Readonly<Record<PlanId, PlanConfig>> = Object.freeze({
  starter: {
    id: "starter",
    name: "Starter",
    prices: { monthly: 299, annual: 2990 },
    entitlements: { instagramAccounts: 1, activeAutomations: 5, successfulRepliesPerMonth: 1000, dataExport: false, prioritySupport: false },
  },
  growth: {
    id: "growth",
    name: "Growth",
    prices: { monthly: 699, annual: 6990 },
    entitlements: { instagramAccounts: 2, activeAutomations: 20, successfulRepliesPerMonth: 5000, dataExport: true, prioritySupport: false },
  },
  pro: {
    id: "pro",
    name: "Pro",
    prices: { monthly: 1499, annual: 14990 },
    entitlements: { instagramAccounts: 5, activeAutomations: 50, successfulRepliesPerMonth: 20000, dataExport: true, prioritySupport: true },
  },
});

export const PLAN_IDS: readonly PlanId[] = ["starter", "growth", "pro"];
export const INTERVALS: readonly BillingInterval[] = ["monthly", "annual"];

export const isPlanId = (v: unknown): v is PlanId => typeof v === "string" && (PLAN_IDS as readonly string[]).includes(v);
export const isInterval = (v: unknown): v is BillingInterval => v === "monthly" || v === "annual";

/** Price in paise (Dodo and Payment records use minor units). */
export const pricePaise = (plan: PlanId, interval: BillingInterval) => PLANS[plan].prices[interval] * 100;

/** Rank used to tell upgrades from downgrades. */
export const planRank: Record<PlanId, number> = { starter: 1, growth: 2, pro: 3 };
