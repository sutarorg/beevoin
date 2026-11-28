import type { Automation, InstagramAccount, PlanId, SubscriptionStatus, Usage } from "@/lib/api/dashboard-contracts";
import type { Explained } from "@/lib/dashboard/errors";

/** Server-loaded facts the builder needs. All of it comes from the Beevo API — nothing is invented client-side. */
export interface BuilderEnv {
  mode: "create" | "edit";
  accounts: InstagramAccount[];
  accountsError: Explained | null;
  plan: { id: PlanId; status: SubscriptionStatus } | null;
  usage: Usage | null;
  automation?: Automation;
  /** Where Instagram OAuth returns to (allowlisted by the server action). */
  oauthReturn: string;
}
