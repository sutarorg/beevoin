import type { IntegrationCheck, IntegrationStatus } from "@/lib/api/admin-contracts";

/**
 * The status the UI may display. A green "Operational" badge is only allowed when the backend reports
 * `operational` AND it is backed by a real health check or a recorded approval with a timestamp.
 * Anything else that claims to be operational is shown as "Unverified".
 * Reels proof additionally requires a recorded approval (an automated ping cannot prove the private-reply flow).
 */
export function trustedStatus(c: Pick<IntegrationCheck, "key" | "status" | "evidence">): IntegrationStatus {
  if (c.status !== "operational") return c.status;
  const { kind, checkedAt } = c.evidence;
  if (!checkedAt || Number.isNaN(Date.parse(checkedAt))) return "unverified";
  if (c.key === "reels_proof" || c.key === "posts_capability" || c.key === "dodo_merchant_review" || c.key === "meta_app") return kind === "recorded_approval" ? "operational" : "unverified";
  return kind === "health_check" || kind === "recorded_approval" ? "operational" : "unverified";
}

export function wasDowngraded(c: Pick<IntegrationCheck, "key" | "status" | "evidence">): boolean {
  return c.status === "operational" && trustedStatus(c) !== "operational";
}
