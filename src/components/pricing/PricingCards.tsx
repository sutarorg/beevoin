"use client";

import { useId, useState } from "react";
import { ButtonLink } from "@/components/ui/Button";
import { IconCheck } from "@/components/ui/Icons";
import { plans, formatINR, formatCount, annualSaving, type BillingInterval, type Plan } from "@/content/pricing";
import { cn } from "@/lib/cn";

export function PricingCards({ headingLevel = "h3" }: { headingLevel?: "h2" | "h3" }) {
  const [interval, setInterval] = useState<BillingInterval>("monthly");
  return (
    <div>
      <BillingToggle value={interval} onChange={setInterval} />
      <p className="sr-only" aria-live="polite">
        Showing {interval === "monthly" ? "monthly" : "annual"} prices.
      </p>
      <ul className="mx-auto mt-10 grid max-w-[1120px] gap-5 md:grid-cols-3 lg:gap-6">
        {plans.map((plan) => (
          <li key={plan.id} className="flex">
            <PlanCard plan={plan} interval={interval} headingLevel={headingLevel} />
          </li>
        ))}
      </ul>
    </div>
  );
}

function BillingToggle({ value, onChange }: { value: BillingInterval; onChange: (v: BillingInterval) => void }) {
  const name = useId();
  const options: { value: BillingInterval; label: string }[] = [
    { value: "monthly", label: "Monthly" },
    { value: "annual", label: "Annual" },
  ];
  return (
    <fieldset className="flex flex-col items-center gap-3">
      <legend className="sr-only">Billing period</legend>
      <div className="relative inline-grid grid-cols-2 rounded-full bg-lavender-50 p-1 ring-1 ring-lavender-200">
        <span
          aria-hidden="true"
          className={cn(
            "absolute inset-y-1 left-1 w-[calc(50%-4px)] rounded-full bg-white shadow-[0_2px_8px_-2px_rgba(48,30,140,0.25)] ring-1 ring-line transition-transform duration-300 ease-[cubic-bezier(.22,1,.36,1)]",
            value === "annual" && "translate-x-full",
          )}
        />
        {options.map((o) => (
          <label
            key={o.value}
            className={cn(
              "relative z-10 flex h-10 min-w-[118px] cursor-pointer items-center justify-center rounded-full px-5 text-[0.9rem] font-semibold transition-colors has-[:focus-visible]:outline has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-violet-600",
              value === o.value ? "text-ink-950" : "text-ink-500 hover:text-ink-800",
            )}
          >
            <input
              type="radio"
              name={name}
              value={o.value}
              checked={value === o.value}
              onChange={() => onChange(o.value)}
              className="sr-only"
            />
            {o.label}
          </label>
        ))}
      </div>
      <p className="flex items-center gap-2 text-[0.8125rem] text-ink-500">
        <span className="shrink-0 whitespace-nowrap rounded-full bg-honey-400 px-2 py-0.5 text-[0.75rem] font-bold text-ink-950">2 months free</span>
        Annual plans cost 10× the monthly price.
      </p>
    </fieldset>
  );
}

function PlanCard({ plan, interval, headingLevel }: { plan: Plan; interval: BillingInterval; headingLevel: "h2" | "h3" }) {
  const dark = plan.emphasised;
  const H = headingLevel;
  const price = interval === "monthly" ? plan.price.monthly : plan.price.annual;
  const items = [
    `${formatCount(plan.limits.instagramAccounts)} Instagram account${plan.limits.instagramAccounts > 1 ? "s" : ""}`,
    `${formatCount(plan.limits.activeAutomations)} active automations`,
    `${formatCount(plan.limits.successfulRepliesPerMonth)} successful private replies per billing month`,
  ];
  if (plan.extras.dataExport) items.push("Data export");
  if (plan.extras.prioritySupport) items.push("Priority support");

  return (
    <article
      className={cn(
        "relative flex w-full flex-col rounded-[28px] p-7 lg:p-8",
        dark
          ? "bg-night-950 text-white shadow-[0_30px_60px_-30px_rgba(48,30,140,0.75)] ring-1 ring-violet-600/40"
          : "border border-line bg-white shadow-soft",
      )}
    >
      {dark ? (
        <span aria-hidden="true" className="pointer-events-none absolute inset-0 overflow-hidden rounded-[28px]">
          <span className="absolute -right-16 -top-20 size-56 rounded-full bg-[radial-gradient(closest-side,rgba(109,74,255,0.55),transparent)]" />
          <span className="absolute -bottom-24 -left-10 size-56 rounded-full bg-[radial-gradient(closest-side,rgba(194,59,212,0.3),transparent)]" />
        </span>
      ) : null}
      <div className="relative">
        <H className={cn("font-display text-[1.25rem] font-bold tracking-[-0.02em]", dark ? "text-white" : "text-ink-950")}>{plan.name}</H>
        <p className={cn("mt-1.5 min-h-[2.8em] text-[0.9rem] leading-snug", dark ? "text-night-200" : "text-ink-500")}>{plan.summary}</p>
        <div className="mt-6 flex items-baseline gap-1.5">
          <span className="font-display text-[2.6rem] font-extrabold leading-none tracking-[-0.035em]">{formatINR(price)}</span>
          <span className={cn("text-[0.95rem] font-medium", dark ? "text-night-200" : "text-ink-500")}>/ {interval === "monthly" ? "month" : "year"}</span>
        </div>
        <p className={cn("mt-2 min-h-[1.5em] text-[0.8125rem]", dark ? "text-night-200" : "text-ink-500")}>
          {interval === "monthly" ? (
            <>or {formatINR(plan.price.annual)} / year billed annually</>
          ) : (
            <>Save {formatINR(annualSaving(plan))} compared with paying monthly</>
          )}
        </p>
        <ButtonLink
          href={`/signup?plan=${plan.id}&billing=${interval}`}
          variant={dark ? "light" : "primary"}
          size="lg"
          className="mt-6 w-full"
          aria-label={`Get Started with ${plan.name} (${interval})`}
        >
          Get Started
        </ButtonLink>
        <ul className={cn("mt-7 grid gap-3 border-t pt-6 text-[0.9rem]", dark ? "border-white/12" : "border-line")}>
          {items.map((it) => (
            <li key={it} className="flex gap-3">
              <span className={cn("mt-0.5 grid size-5 shrink-0 place-items-center rounded-full", dark ? "bg-white/12 text-honey-300" : "bg-lavender-100 text-violet-700")}>
                <IconCheck className="size-3.5" strokeWidth={2.4} />
              </span>
              <span className={dark ? "text-white" : "text-ink-800"}>{it}</span>
            </li>
          ))}
        </ul>
      </div>
    </article>
  );
}
