import { getPlan, type BillingInterval, type PlanId } from "@/content/pricing";

export const planName = (id: PlanId | null | undefined) => (id ? getPlan(id)?.name ?? id : "No plan");
export const intervalLabel = (i: BillingInterval | null | undefined) => (i === "annual" ? "Annual" : i === "monthly" ? "Monthly" : "—");
export const limitText = (used: number, limit: number | null) => (limit === null ? `${used}` : `${used} / ${limit}`);
