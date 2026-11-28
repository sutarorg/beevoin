"use client";

import Link from "next/link";
import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import type { InstagramAccount } from "@/lib/api/dashboard-contracts";
import { startInstagramConnect } from "@/app/actions/dashboard";
import { accountProblem, issueCopy } from "@/lib/automation/validate";
import type { Explained } from "@/lib/dashboard/errors";
import { accountType } from "@/lib/dashboard/labels";
import { getPlan } from "@/content/pricing";
import { fmtNum } from "@/lib/dashboard/format";
import { AccountAvatar } from "@/components/dashboard/bits";
import { Badge, ExplainedNotice, Notice, primaryBtn, secondaryBtn } from "@/components/dashboard/ui";
import { Spinner } from "@/components/dashboard/ConfirmDialog";
import { IconCheck, IconLock } from "@/components/ui/Icons";
import { cn } from "@/lib/cn";
import type { BuilderEnv } from "./types";

export function AccountStep({ env, selectedId, onSelect, error, locked }: { env: BuilderEnv; selectedId: string | null; onSelect: (id: string) => void; error?: string; locked?: boolean }) {
  const router = useRouter();
  const plan = env.plan ? getPlan(env.plan.id) : undefined;
  const meter = env.usage?.instagramAccounts;
  const atAccountLimit = meter ? meter.used >= meter.limit : false;

  if (env.accountsError)
    return <ExplainedNotice error={env.accountsError} retry={<button type="button" onClick={() => router.refresh()} className="inline-flex h-9 items-center rounded-full bg-white px-4 text-[0.85rem] font-semibold text-ink-950 ring-1 ring-black/10">Try again</button>} />;

  if (!env.accounts.length)
    return (
      <div className="grid gap-4 rounded-2xl border border-dashed border-violet-400/50 bg-lavender-50/60 p-5 sm:p-6">
        <div>
          <p className="font-display text-[1.05rem] font-bold text-ink-950">Connect an Instagram account first</p>
          <p className="mt-1 max-w-prose text-[0.9rem] text-ink-700">Beevo needs a connected Instagram Business or Creator account to list your posts and send private replies. You’ll approve access on Instagram — Beevo never asks for your password. You’ll come straight back here afterwards.</p>
        </div>
        {atAccountLimit && meter ? <AccountLimit used={meter.used} limit={meter.limit} planName={plan?.name} /> : <ConnectButton returnTo={env.oauthReturn} primary label="Connect Instagram" />}
      </div>
    );

  return (
    <div className="grid gap-5">
      <fieldset className="grid gap-2.5" aria-describedby={error ? "account-error" : undefined} disabled={locked}>
        <legend className="sr-only">Instagram account</legend>
        {env.accounts.map((a) => (
          <AccountOption key={a.id} account={a} selected={a.id === selectedId} onSelect={onSelect} env={env} planName={plan?.name} />
        ))}
      </fieldset>
      {error ? <p id="account-error" className="text-[0.85rem] font-medium text-coral-600">{error}</p> : null}
      <div className="flex flex-col gap-3 border-t border-line pt-4 sm:flex-row sm:items-center sm:justify-between">
        {atAccountLimit && meter ? (
          <AccountLimit used={meter.used} limit={meter.limit} planName={plan?.name} />
        ) : (
          <>
            <p className="min-w-0 text-[0.85rem] text-ink-500 sm:flex-1">{meter ? `${fmtNum(meter.used)} of ${fmtNum(meter.limit)} Instagram account${meter.limit === 1 ? "" : "s"} on your plan in use.` : "Need a different account?"}</p>
            <div className="sm:shrink-0"><ConnectButton returnTo={env.oauthReturn} label="Connect another account" /></div>
          </>
        )}
      </div>
    </div>
  );
}

function AccountOption({ account: a, selected, onSelect, env, planName }: { account: InstagramAccount; selected: boolean; onSelect: (id: string) => void; env: BuilderEnv; planName?: string }) {
  const problem = accountProblem(a);
  const blocked = Boolean(problem);
  const id = `acct-${a.id}`;
  const status = problem === "account_disconnected" ? { tone: "danger" as const, label: "Disconnected" }
    : problem === "permission_expired" || problem === "permission_missing" ? { tone: "warning" as const, label: "Needs reconnect" }
    : problem === "not_professional_account" ? { tone: "neutral" as const, label: "Not a Professional account" }
    : problem === "account_over_allowance" ? { tone: "warning" as const, label: "Over plan allowance" }
    : { tone: "success" as const, label: "Ready" };
  const limit = env.usage?.instagramAccounts.limit;
  return (
    <div className={cn("relative flex flex-col gap-3 rounded-2xl border p-3.5 transition-colors sm:flex-row sm:items-center", selected ? "border-violet-600 bg-lavender-50 ring-2 ring-violet-600/15" : blocked ? "border-line bg-mist" : "border-line-strong bg-white hover:border-violet-400")}>
      <input
        type="radio"
        name="account"
        id={id}
        value={a.id}
        checked={selected}
        disabled={blocked}
        onChange={() => onSelect(a.id)}
        aria-describedby={`${id}-meta`}
        className="peer absolute inset-0 z-10 size-full cursor-pointer appearance-none rounded-2xl opacity-0 focus-visible:opacity-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-violet-600 disabled:cursor-not-allowed"
      />
      <div className="flex min-w-0 flex-1 items-center gap-3">
        <AccountAvatar account={a} />
        <div className="min-w-0">
          <label htmlFor={id} className="block truncate font-semibold text-ink-950">@{a.username}</label>
          <p id={`${id}-meta`} className="text-[0.8rem] text-ink-500 [overflow-wrap:anywhere]">
            {a.displayName ? `${a.displayName} · ` : ""}{accountType[a.accountType]} · {fmtNum(a.automations.active)} active automation{a.automations.active === 1 ? "" : "s"}
            {problem ? <span className="block text-ink-700">{problem === "account_over_allowance" && limit ? `Your ${planName ?? "current"} plan includes ${fmtNum(limit)} Instagram account${limit === 1 ? "" : "s"}. This one is beyond that allowance.` : issueCopy[problem]}</span> : null}
          </p>
        </div>
      </div>
      <div className="relative z-20 flex shrink-0 flex-wrap items-center gap-2 pl-[3.75rem] sm:pl-0">
        {selected ? <span className="inline-flex items-center gap-1 text-[0.8rem] font-semibold text-violet-800"><IconCheck className="size-4" aria-hidden="true" strokeWidth={2.4} />Selected</span> : <Badge tone={status.tone}>{status.label}</Badge>}
        {problem === "permission_expired" || problem === "permission_missing" || problem === "account_disconnected" ? <ConnectButton returnTo={env.oauthReturn} reconnectId={a.id} label="Reconnect" small /> : null}
        {problem === "account_over_allowance" ? <Link href="/dashboard/billing#plans" className="inline-flex h-8 items-center rounded-full bg-white px-3 text-[0.8rem] font-semibold text-violet-800 ring-1 ring-inset ring-violet-400/50">View plans</Link> : null}
      </div>
    </div>
  );
}

function AccountLimit({ used, limit, planName }: { used: number; limit: number; planName?: string }) {
  return (
    <Notice tone="warning" title={`Your ${planName ?? "current"} plan includes ${fmtNum(limit)} Instagram account${limit === 1 ? "" : "s"} — ${limit === 1 ? "it’s" : "all are"} in use`} className="w-full" action={<Link href="/dashboard/billing#plans" className="inline-flex h-9 items-center rounded-full bg-white px-4 text-[0.85rem] font-semibold text-ink-950 ring-1 ring-black/10">View plans</Link>}>
      {used > limit
        ? `${fmtNum(used)} accounts are connected, so ${fmtNum(used - limit)} of them can’t be used for automations right now. Disconnect an account or change plan to use it.`
        : "Disconnect an account or change plan to connect another."}
    </Notice>
  );
}

/** Starts the official Instagram authorisation. The builder draft is already saved in this tab, so it is restored on return. */
export function ConnectButton({ returnTo, reconnectId, label, primary, small }: { returnTo: string; reconnectId?: string; label: string; primary?: boolean; small?: boolean }) {
  const [pending, start] = useTransition();
  const [error, setError] = useState<Explained | null>(null);
  const go = () =>
    start(async () => {
      setError(null);
      try {
        const r = await startInstagramConnect(reconnectId, returnTo);
        if (r.ok) window.location.assign(r.data.externalUrl);
        else setError(r.error);
      } catch {
        setError({ title: "Couldn’t reach Beevo", message: "Check your connection and try again.", tone: "error", retry: true });
      }
    });
  return (
    <span className="grid gap-2">
      <button type="button" onClick={go} disabled={pending} className={small ? "inline-flex h-8 items-center gap-1.5 rounded-full bg-violet-700 px-3 text-[0.8rem] font-semibold text-white hover:bg-violet-800 disabled:opacity-60" : cn(primary ? primaryBtn : secondaryBtn, "w-full sm:w-fit")}>
        {pending ? <Spinner /> : <IconLock className={small ? "size-3.5" : "size-4"} aria-hidden="true" />}
        {pending ? "Opening Instagram…" : label}
      </button>
      {error ? <ExplainedNotice error={error} /> : null}
    </span>
  );
}
