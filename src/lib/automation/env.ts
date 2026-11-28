import "server-only";
import { instagramApi, profileApi } from "@/lib/api/dashboard";
import type { Automation } from "@/lib/api/dashboard-contracts";
import { redirectIfUnauthorized } from "@/lib/dashboard/guard";
import { explain } from "@/lib/dashboard/errors";
import type { BuilderEnv } from "@/components/automation-builder/types";

/** Loads everything the builder needs from the Beevo API. Failures are passed through as explanations, never replaced with sample data. */
export async function loadBuilderEnv(automation?: Automation): Promise<BuilderEnv> {
  const [accounts, me] = await Promise.all([instagramApi.list(), profileApi.me()]);
  await redirectIfUnauthorized(accounts);
  await redirectIfUnauthorized(me);
  const sub = me.ok ? me.data.subscription : null;
  return {
    mode: automation ? "edit" : "create",
    accounts: accounts.ok ? accounts.data : [],
    accountsError: accounts.ok ? null : explain(accounts),
    plan: sub ? { id: sub.plan, status: sub.status } : null,
    usage: me.ok ? me.data.usage : null,
    automation,
    oauthReturn: automation ? `/dashboard/automations/${automation.id}?edit=1` : "/dashboard/automations/create",
  };
}

export function readConnect(sp: Record<string, string | string[] | undefined>) {
  const c = sp.connect;
  if (c !== "success" && c !== "cancelled" && c !== "error") return null;
  const reason = typeof sp.reason === "string" && /^[a-z_]{1,60}$/.test(sp.reason) ? sp.reason : undefined;
  return { status: c, reason } as const;
}
