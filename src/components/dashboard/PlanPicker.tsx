"use client";

import { useState } from "react";
import type { Subscription, Usage } from "@/lib/api/dashboard-contracts";
import { changePlan, startCheckout } from "@/app/actions/dashboard";
import { plans, formatINR, formatCount, type BillingInterval, type PlanId } from "@/content/pricing";
import { IconCheck } from "@/components/ui/Icons";
import { cn } from "@/lib/cn";
import { ActionButton } from "./ActionButton";
import { primaryBtn, secondaryBtn } from "./ui";

/**
 * Plan catalogue comes from src/content/pricing.ts (the single source shared with the public site).
 * Every action goes to the backend; no plan changes are shown until the backend/provider confirms them.
 */
export function PlanPicker({ subscription, usage, intent }: { subscription: Subscription | null; usage: Usage | null; intent: { plan?: PlanId; interval?: BillingInterval } }) {
  const live = subscription && (subscription.status === "active" || subscription.status === "on_hold") ? subscription : null;
  const pending = subscription?.status === "pending";
  const [interval, setInterval] = useState<BillingInterval>(intent.interval ?? subscription?.interval ?? "monthly");
  const rank: Record<PlanId, number> = { starter: 0, growth: 1, pro: 2 };

  return (
    <div className="grid gap-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div role="radiogroup" aria-label="Billing interval" className="inline-flex rounded-full bg-white p-1 ring-1 ring-inset ring-line-strong">
          {(["monthly", "annual"] as const).map((b) => (
            <label key={b} className={cn("relative flex h-9 cursor-pointer items-center rounded-full px-4 text-[0.85rem] font-semibold transition-colors has-[:focus-visible]:ring-4 has-[:focus-visible]:ring-violet-600/20", interval === b ? "bg-ink-950 text-white" : "text-ink-700 hover:text-violet-800")}>
              <input type="radio" name="interval" value={b} checked={interval === b} onChange={() => setInterval(b)} className="sr-only" />
              {b === "monthly" ? "Monthly" : "Annual"}
              {b === "annual" ? <span className={cn("ml-2 whitespace-nowrap rounded-full px-1.5 py-0.5 text-[0.7rem] font-bold", interval === b ? "bg-honey-400 text-ink-950" : "bg-honey-300/70 text-ink-950")}>2 months free</span> : null}
            </label>
          ))}
        </div>
        <p className="text-[0.8rem] text-ink-500">Prices in INR. Applicable taxes are calculated by our payment provider and shown before you pay.</p>
      </div>

      <ul className="grid gap-4 md:grid-cols-3">
        {plans.map((p) => {
          const isCurrent = live?.plan === p.id && live.interval === interval;
          const isCurrentPlan = live?.plan === p.id;
          const price = interval === "annual" ? p.price.annual : p.price.monthly;
          const highlighted = intent.plan === p.id && !live;
          const over: string[] = [];
          if (usage && live && rank[p.id] < rank[live.plan]) {
            if (usage.activeAutomations.used > p.limits.activeAutomations) over.push(`pause ${usage.activeAutomations.used - p.limits.activeAutomations} active automation${usage.activeAutomations.used - p.limits.activeAutomations === 1 ? "" : "s"}`);
            if (usage.instagramAccounts.used > p.limits.instagramAccounts) over.push(`disconnect ${usage.instagramAccounts.used - p.limits.instagramAccounts} Instagram account${usage.instagramAccounts.used - p.limits.instagramAccounts === 1 ? "" : "s"}`);
          }
          const label = isCurrentPlan && !isCurrent ? `Switch to ${interval} billing` : rank[p.id] > (live ? rank[live.plan] : -1) ? `Upgrade to ${p.name}` : `Switch to ${p.name}`;
          return (
            <li key={p.id} className={cn("relative flex flex-col rounded-[18px] border bg-white p-5", isCurrent ? "border-violet-600 ring-4 ring-violet-600/10" : highlighted ? "border-violet-500" : p.emphasised ? "border-lavender-300" : "border-line")}>
              <div className="flex items-start justify-between gap-2">
                <h3 className="font-display text-[1.15rem] font-bold tracking-[-0.02em] text-ink-950">{p.name}</h3>
                {isCurrent ? <span className="rounded-full bg-violet-700 px-2.5 py-1 text-[0.7rem] font-bold text-white">Current plan</span> : highlighted ? <span className="rounded-full bg-lavender-100 px-2.5 py-1 text-[0.7rem] font-bold text-violet-800">Your selection</span> : null}
              </div>
              <p className="mt-1 text-[0.85rem] text-ink-500">{p.summary}</p>
              <p className="mt-4 font-display text-[1.9rem] font-bold leading-none tracking-[-0.03em] text-ink-950">
                {formatINR(price)}<span className="ml-1 text-[0.9rem] font-semibold text-ink-500">/{interval === "annual" ? "year" : "month"}</span>
              </p>
              <p className="mt-1 text-[0.78rem] text-ink-500">{interval === "annual" ? "Charged once a year" : "Charged every month"}</p>
              <ul className="mt-4 grid gap-2 text-[0.85rem] text-ink-800">
                <Ent>{p.limits.instagramAccounts} Instagram account{p.limits.instagramAccounts === 1 ? "" : "s"}</Ent>
                <Ent>{p.limits.activeAutomations} active automations</Ent>
                <Ent>{formatCount(p.limits.successfulRepliesPerMonth)} successful private replies / billing month</Ent>
                <Ent off={!p.extras.dataExport}>Data export</Ent>
                <Ent off={!p.extras.prioritySupport}>Priority support</Ent>
              </ul>
              <div className="mt-auto grid gap-2 pt-5">
                {isCurrent ? (
                  <p className="flex h-10 items-center justify-center rounded-full bg-lavender-50 text-[0.85rem] font-semibold text-violet-800">Your current plan</p>
                ) : pending ? (
                  <p className="flex h-10 items-center justify-center rounded-full bg-mist text-[0.85rem] font-semibold text-ink-500">Awaiting payment confirmation</p>
                ) : live ? (
                  <ActionButton
                    action={() => changePlan(p.id, interval)}
                    pendingLabel="Updating…"
                    className={cn(rank[p.id] > rank[live.plan] ? primaryBtn : secondaryBtn, "w-full")}
                    confirm={{
                      title: `${label}?`,
                      tone: "primary",
                      confirmLabel: "Confirm change",
                      body: (
                        <>
                          <p>
                            {rank[p.id] > rank[live.plan] || (isCurrentPlan && interval === "annual")
                              ? `New price: ${formatINR(price)}/${interval === "annual" ? "year" : "month"}. Upgrades apply straight away; any amount due is calculated by our payment provider and shown before you pay.`
                              : `New price: ${formatINR(price)}/${interval === "annual" ? "year" : "month"}. This change takes effect at your next renewal; you keep your current plan until then.`}
                          </p>
                          {over.length ? <p className="mt-3 rounded-xl bg-[#fff8e6] p-3 text-[#6b4a00]">Your current usage is above {p.name}’s limits. Before the change takes effect you’ll need to {over.join(" and ")}. Nothing is deleted automatically.</p> : null}
                        </>
                      ),
                    }}
                  >
                    {label}
                  </ActionButton>
                ) : (
                  <ActionButton action={() => startCheckout(p.id, interval)} pendingLabel="Opening checkout…" className={cn(highlighted || p.emphasised ? primaryBtn : secondaryBtn, "w-full")}>
                    Continue to checkout
                  </ActionButton>
                )}
              </div>
            </li>
          );
        })}
      </ul>
      <p className="text-[0.8rem] text-ink-500">Every plan includes the same automation features. There’s no free plan or trial. Payments are non-refundable — see the <a href="/cancellation-policy" className="font-semibold text-violet-700 hover:underline">cancellation policy</a>.</p>
    </div>
  );
}

function Ent({ children, off }: { children: React.ReactNode; off?: boolean }) {
  return (
    <li className={cn("flex items-start gap-2", off && "text-ink-300")}>
      <span aria-hidden="true" className={cn("mt-0.5 grid size-4 shrink-0 place-items-center rounded-full", off ? "bg-[#f3f2f8]" : "bg-mint-50 text-mint-700")}>{off ? <span className="h-px w-2 bg-ink-300" /> : <IconCheck className="size-2.5" strokeWidth={3} />}</span>
      <span>{off ? <><span className="sr-only">Not included: </span>{children}</> : children}</span>
    </li>
  );
}
