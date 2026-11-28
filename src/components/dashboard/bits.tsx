import Image from "next/image";
import Link from "next/link";
import type { Automation, DeliveryEvent, InstagramAccount, MediaType, Subscription, Trigger, Usage } from "@/lib/api/dashboard-contracts";
import { IconGrid, IconHash, IconPlay, IconReply, IconUser, IconArrowRight } from "@/components/ui/Icons";
import { automationStatus, deliveryBadge, deliveryReason, mediaType, subscriptionStatus } from "@/lib/dashboard/labels";
import { fmtDate, fmtDateTime, fmtNum, fmtPeriod } from "@/lib/dashboard/format";
import { getPlan, formatINR } from "@/content/pricing";
import { cn } from "@/lib/cn";
import { Badge, Card, Meter, TextLink } from "./ui";

/* ───────── Media ───────── */
export function MediaThumb({ url, type, size = "md", className }: { url: string | null; type: MediaType; size?: "sm" | "md" | "lg"; className?: string }) {
  const dim = size === "sm" ? "size-10 rounded-lg" : size === "lg" ? "size-20 rounded-2xl" : "size-12 rounded-xl";
  return (
    <span className={cn("relative grid shrink-0 place-items-center overflow-hidden bg-[linear-gradient(135deg,#eee8ff,#f9e9fb)] text-violet-700 ring-1 ring-lavender-200", dim, className)}>
      {url ? (
        <Image src={url} alt="" fill sizes="80px" unoptimized className="object-cover" />
      ) : type === "video" || type === "reel" ? (
        <IconPlay className="size-4" aria-hidden="true" />
      ) : (
        <IconGrid className="size-4" aria-hidden="true" />
      )}
    </span>
  );
}

export function mediaSummary(m: { type: MediaType; caption: string | null; postedAt?: string | null }): string {
  const cap = m.caption?.trim();
  const short = cap ? `“${cap.length > 60 ? `${cap.slice(0, 58).trimEnd()}…` : cap}”` : "No caption";
  return `${mediaType[m.type]} · ${short}`;
}

/* ───────── Trigger ───────── */
export function TriggerSummary({ trigger, max = 3 }: { trigger: Trigger; max?: number }) {
  if (trigger.type === "any_comment")
    return <span className="inline-flex items-center gap-1.5 text-[0.85rem] text-ink-700"><IconReply className="size-3.5 text-violet-600" aria-hidden="true" />Any comment</span>;
  const shown = trigger.keywords.slice(0, max);
  const more = trigger.keywords.length - shown.length;
  return (
    <span className="inline-flex flex-wrap items-center gap-1.5 text-[0.85rem] text-ink-700">
      <IconHash className="size-3.5 text-violet-600" aria-hidden="true" />
      <span className="sr-only">Keywords:</span>
      {shown.map((k) => (
        <span key={k} className="rounded-md bg-lavender-50 px-1.5 py-0.5 font-mono text-[0.75rem] font-semibold text-violet-800 ring-1 ring-inset ring-lavender-200 [overflow-wrap:anywhere]">{k}</span>
      ))}
      {more > 0 ? <span className="text-[0.8rem] text-ink-500">+{more} more</span> : null}
    </span>
  );
}

/* ───────── Account ───────── */
export function AccountAvatar({ account, size = "md" }: { account: Pick<InstagramAccount, "username" | "profilePictureUrl">; size?: "sm" | "md" | "lg" }) {
  const dim = size === "sm" ? "size-8" : size === "lg" ? "size-14" : "size-11";
  return (
    <span className={cn("relative grid shrink-0 place-items-center overflow-hidden rounded-full bg-[linear-gradient(135deg,#6d4aff,#a82bc4)] text-white ring-2 ring-white", dim)}>
      {account.profilePictureUrl ? (
        <Image src={account.profilePictureUrl} alt="" fill sizes="56px" unoptimized className="object-cover" />
      ) : (
        <IconUser className={size === "lg" ? "size-6" : "size-4"} aria-hidden="true" />
      )}
    </span>
  );
}

/* ───────── Automations ───────── */
export function AutomationMiniRow({ a }: { a: Automation }) {
  const s = automationStatus[a.status];
  return (
    <li>
      <Link href={`/dashboard/automations/${a.id}`} className="group flex items-center gap-3 rounded-xl px-3 py-2.5 transition-colors hover:bg-lavender-50/70">
        <MediaThumb url={a.media.thumbnailUrl} type={a.media.type} size="sm" />
        <span className="min-w-0 flex-1">
          <span className="block truncate text-[0.925rem] font-semibold text-ink-950 group-hover:text-violet-800">{a.name}</span>
          <span className="block truncate text-[0.8rem] text-ink-500">@{a.account.username} · {a.trigger.type === "any_comment" ? "Any comment" : `${a.trigger.keywords.length} keyword${a.trigger.keywords.length === 1 ? "" : "s"}`}</span>
        </span>
        {a.issues.length ? <Badge tone="danger">Needs attention</Badge> : <Badge tone={s.tone}>{s.label}</Badge>}
      </Link>
    </li>
  );
}

/* ───────── Delivery activity ───────── */
export function DeliveryList({ events, showAutomation = true }: { events: DeliveryEvent[]; showAutomation?: boolean }) {
  return (
    <ul className="divide-y divide-line">
      {events.map((e) => {
        const o = deliveryBadge(e);
        return (
          <li key={e.id} className="flex items-start gap-3 px-5 py-3">
            <span aria-hidden="true" className={cn("mt-1.5 size-2 shrink-0 rounded-full", e.outcome === "sent" ? "bg-mint-500" : e.outcome === "skipped" ? "bg-ink-300" : "bg-coral-600")} />
            <div className="min-w-0 flex-1">
              <p className="text-[0.9rem] text-ink-950 [overflow-wrap:anywhere]">
                <span className="font-semibold">{e.outcome === "sent" ? "Private reply sent" : e.outcome === "skipped" ? "Comment skipped" : "Private reply not sent"}</span>
                {e.commenterUsername ? <span className="text-ink-700"> · @{e.commenterUsername}</span> : null}
              </p>
              <p className="mt-0.5 text-[0.8rem] text-ink-500 [overflow-wrap:anywhere]">
                {showAutomation ? <><Link href={`/dashboard/automations/${e.automationId}`} className="font-medium text-ink-700 hover:text-violet-700">{e.automationName}</Link> · </> : null}
                {e.reason ? deliveryReason[e.reason] : e.commentExcerpt ? `“${e.commentExcerpt}”` : `@${e.accountUsername}`}
              </p>
            </div>
            <div className="flex shrink-0 flex-col items-end gap-1">
              <Badge tone={o.tone} dot={false}>{o.label}</Badge>
              <time dateTime={e.occurredAt} className="whitespace-nowrap text-[0.75rem] text-ink-500">{fmtDateTime(e.occurredAt)}</time>
            </div>
          </li>
        );
      })}
    </ul>
  );
}

/* ───────── Plan panel (contextual) ───────── */
export function PlanPanel({ subscription, usage }: { subscription: Subscription | null; usage: Usage | null }) {
  if (!subscription)
    return (
      <Card as="aside" aria-labelledby="plan-panel" className="overflow-hidden">
        <div className="bg-[linear-gradient(135deg,#1d1950,#0b0928)] p-5 text-white">
          <p id="plan-panel" className="text-[0.8rem] font-semibold uppercase tracking-[0.08em] text-night-300">Your plan</p>
          <p className="mt-1 font-display text-[1.25rem] font-bold">No active plan</p>
          <p className="mt-1.5 text-[0.875rem] leading-relaxed text-night-200">Automations run only with an active plan. Plans start at {formatINR(299)}/month. There’s no free plan or trial.</p>
        </div>
        <div className="p-5"><Link href="/dashboard/billing#plans" className="inline-flex h-10 w-full items-center justify-center rounded-full bg-violet-700 text-[0.875rem] font-semibold text-white hover:bg-violet-800">Choose a plan</Link></div>
      </Card>
    );
  const plan = getPlan(subscription.plan);
  const st = subscriptionStatus[subscription.status];
  return (
    <Card as="aside" aria-labelledby="plan-panel" className="overflow-hidden">
      <div className="relative overflow-hidden bg-[linear-gradient(135deg,#1d1950,#0b0928)] p-5 text-white">
        <div aria-hidden="true" className="absolute -right-10 -top-12 size-40 rounded-full bg-[radial-gradient(closest-side,rgba(194,59,212,0.45),transparent)]" />
        <p id="plan-panel" className="relative text-[0.8rem] font-semibold uppercase tracking-[0.08em] text-night-300">Your plan</p>
        <div className="relative mt-1 flex flex-wrap items-center gap-2">
          <p className="font-display text-[1.35rem] font-bold">{plan?.name ?? subscription.plan}</p>
          <span className="rounded-full bg-white/10 px-2 py-0.5 text-[0.75rem] font-semibold text-night-200 ring-1 ring-white/15">{subscription.interval === "annual" ? "Annual" : "Monthly"}</span>
        </div>
        <div className="relative mt-3"><Badge tone={st.tone} className="ring-white/20">{st.label}</Badge></div>
      </div>
      <div className="grid gap-4 p-5">
        {usage ? (
          <>
            <UsageLine critical label="Successful private replies" used={usage.successfulReplies.used} limit={usage.successfulReplies.limit} />
            <UsageLine label="Active automations" used={usage.activeAutomations.used} limit={usage.activeAutomations.limit} />
            <UsageLine label="Instagram accounts" used={usage.instagramAccounts.used} limit={usage.instagramAccounts.limit} />
            <p className="text-[0.8rem] text-ink-500">Billing month: {fmtPeriod(usage.period.start, usage.period.end)}</p>
          </>
        ) : null}
        <dl className="grid gap-1 border-t border-line pt-3 text-[0.85rem]">
          <div className="flex justify-between gap-3"><dt className="text-ink-500">{subscription.cancelAtPeriodEnd ? "Ends" : "Renews"}</dt><dd className="font-medium text-ink-950">{subscription.cancelAtPeriodEnd ? fmtDate(subscription.currentPeriodEnd) : subscription.renewsAt ? fmtDate(subscription.renewsAt) : "Not yet confirmed"}</dd></div>
          <div className="flex justify-between gap-3"><dt className="text-ink-500">Data export</dt><dd className="font-medium text-ink-950">{subscription.entitlements.dataExport ? "Included" : "Not included"}</dd></div>
          <div className="flex justify-between gap-3"><dt className="text-ink-500">Priority support</dt><dd className="font-medium text-ink-950">{subscription.entitlements.prioritySupport ? "Included" : "Not included"}</dd></div>
        </dl>
        <TextLink href="/dashboard/billing">Manage billing <IconArrowRight className="size-3.5" aria-hidden="true" /></TextLink>
      </div>
    </Card>
  );
}

export function UsageLine({ label, used, limit, critical = false }: { label: string; used: number; limit: number; critical?: boolean }) {
  const left = Math.max(0, limit - used);
  return (
    <div>
      <div className="mb-1.5 flex items-baseline justify-between gap-3 text-[0.85rem]">
        <span className="font-medium text-ink-800">{label}</span>
        <span className="whitespace-nowrap tabular-nums text-ink-500"><span className="font-semibold text-ink-950">{fmtNum(used)}</span> / {fmtNum(limit)}</span>
      </div>
      <Meter used={used} limit={limit} label={label} size="sm" critical={critical} />
      {used >= limit ? <p className={`mt-1 text-[0.75rem] font-medium ${critical ? "text-coral-600" : "text-[#7a5200]"}`}>{critical ? "Allowance used — replies pause until the next billing month" : "Plan limit reached"}</p> : <p className="sr-only">{fmtNum(left)} remaining</p>}
    </div>
  );
}
