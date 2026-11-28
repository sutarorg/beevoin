import Image from "next/image";
import Link from "next/link";
import type { ReactNode } from "react";
import { cn } from "@/lib/cn";
import { IconCheck, IconInfo, IconClock, IconPause, IconX } from "@/components/ui/Icons";
import type { Explained } from "@/lib/dashboard/errors";
import { pct, fmtNum } from "@/lib/dashboard/format";

/* ───────── Layout ───────── */
export function PageHeader({ title, description, actions, eyebrow, children }: { title: ReactNode; description?: ReactNode; actions?: ReactNode; eyebrow?: ReactNode; children?: ReactNode }) {
  return (
    <header className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
      <div className="min-w-0">
        {eyebrow ? <div className="mb-1.5 text-[0.8125rem] font-semibold text-violet-700">{eyebrow}</div> : null}
        <h1 className="font-display text-[1.6rem] font-bold leading-tight tracking-[-0.03em] text-ink-950 sm:text-[1.85rem] [overflow-wrap:anywhere]">{title}</h1>
        {description ? <p className="mt-1.5 max-w-2xl text-[0.95rem] leading-relaxed text-ink-700">{description}</p> : null}
        {children}
      </div>
      {actions ? <div className="flex min-w-0 flex-wrap items-center gap-2 sm:max-w-[26rem] sm:flex-none sm:justify-end">{actions}</div> : null}
    </header>
  );
}

export function Card({ children, className, as: As = "section", ...rest }: { children: ReactNode; className?: string; as?: "section" | "div" | "article" | "aside"; "aria-labelledby"?: string; id?: string }) {
  return (
    <As className={cn("rounded-[18px] border border-line bg-white shadow-[0_1px_2px_rgb(14_11_43/0.04),0_12px_32px_-24px_rgb(76_52_180/0.28)]", className)} {...rest}>
      {children}
    </As>
  );
}

export function CardHeader({ title, id, description, action, icon }: { title: ReactNode; id?: string; description?: ReactNode; action?: ReactNode; icon?: ReactNode }) {
  return (
    <div className="flex flex-wrap items-start justify-between gap-3 border-b border-line px-5 py-4">
      <div className="flex min-w-0 flex-1 basis-56 items-start gap-3">
        {icon ? <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-lavender-50 text-violet-700 ring-1 ring-lavender-200">{icon}</span> : null}
        <div className="min-w-0">
          <h2 id={id} className="font-display text-[1.02rem] font-bold tracking-[-0.015em] text-ink-950">{title}</h2>
          {description ? <p className="mt-0.5 text-[0.85rem] leading-relaxed text-ink-500">{description}</p> : null}
        </div>
      </div>
      {action ? <div className="max-w-full shrink-0">{action}</div> : null}
    </div>
  );
}

export function TextLink({ href, children, className }: { href: string; children: ReactNode; className?: string }) {
  return (
    <Link href={href} className={cn("inline-flex items-center gap-1 rounded-md text-[0.875rem] font-semibold text-violet-700 underline-offset-4 hover:underline", className)}>
      {children}
    </Link>
  );
}

/* ───────── Status ───────── */
export type Tone = "success" | "warning" | "danger" | "neutral" | "info";
const toneCls: Record<Tone, string> = {
  success: "bg-mint-50 text-mint-700 ring-mint-500/30",
  warning: "bg-[#fff6dc] text-[#7a5200] ring-honey-400/50",
  danger: "bg-coral-50 text-coral-600 ring-coral-600/25",
  neutral: "bg-[#f3f2f8] text-ink-700 ring-line-strong",
  info: "bg-lavender-50 text-violet-800 ring-lavender-300",
};
const dotCls: Record<Tone, string> = { success: "bg-mint-500", warning: "bg-honey-500", danger: "bg-coral-600", neutral: "bg-ink-300", info: "bg-violet-600" };

export function Badge({ tone, children, className, dot = true }: { tone: Tone; children: ReactNode; className?: string; dot?: boolean }) {
  return (
    <span className={cn("inline-flex h-6 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full px-2.5 text-[0.75rem] font-semibold ring-1 ring-inset", toneCls[tone], className)}>
      {dot ? <span aria-hidden="true" className={cn("size-1.5 rounded-full", dotCls[tone])} /> : null}
      {children}
    </span>
  );
}

/* ───────── Usage meter ───────── */
/** At the limit: `critical` meters (replies — delivery stops) turn coral; others (accounts, automations) turn honey, since a full allowance is not an error. */
export function Meter({ used, limit, label, size = "md", critical = false }: { used: number; limit: number; label: string; size?: "sm" | "md"; critical?: boolean }) {
  const p = pct(used, limit);
  const tone = used >= limit ? (critical ? "bg-coral-600" : "bg-honey-500") : p >= 80 ? "bg-honey-400" : "bg-[linear-gradient(90deg,#6d4aff,#a82bc4)]";
  return (
    <div
      role="meter"
      aria-label={label}
      aria-valuemin={0}
      aria-valuemax={limit}
      aria-valuenow={Math.min(used, limit)}
      aria-valuetext={`${fmtNum(used)} of ${fmtNum(limit)} used`}
      className={cn("w-full overflow-hidden rounded-full bg-lavender-100", size === "sm" ? "h-1.5" : "h-2")}
    >
      <div className={cn("h-full rounded-full transition-[width] duration-500 motion-reduce:transition-none", tone)} style={{ width: `${Math.max(p, used > 0 ? 2 : 0)}%` }} />
    </div>
  );
}

/* ───────── Notices ───────── */
const noticeCls = {
  error: "border-coral-600/25 bg-coral-50 text-[#8f1f37]",
  warning: "border-honey-400/60 bg-[#fff8e6] text-[#6b4a00]",
  pending: "border-honey-400/60 bg-[#fff8e6] text-[#6b4a00]",
  info: "border-lavender-200 bg-lavender-50 text-ink-800",
  success: "border-mint-500/35 bg-mint-50 text-mint-700",
} as const;

export function Notice({ tone, title, children, action, className, live }: { tone: keyof typeof noticeCls; title: ReactNode; children?: ReactNode; action?: ReactNode; className?: string; live?: boolean }) {
  const Icon = tone === "success" ? IconCheck : tone === "pending" ? IconClock : IconInfo;
  return (
    <div role={live ? (tone === "error" ? "alert" : "status") : undefined} className={cn("flex flex-col gap-3 rounded-2xl border p-4 sm:flex-row sm:items-start", noticeCls[tone], className)}>
      <div className="flex min-w-0 flex-1 items-start gap-3">
        <Icon className="mt-0.5 size-4 shrink-0" aria-hidden="true" strokeWidth={2.2} />
        <div className="min-w-0 text-[0.9rem] leading-relaxed">
          <p className="font-semibold">{title}</p>
          {children ? <div className="mt-0.5 [overflow-wrap:anywhere]">{children}</div> : null}
        </div>
      </div>
      {action ? <div className="shrink-0 pl-7 sm:pl-0">{action}</div> : null}
    </div>
  );
}

export function ExplainedNotice({ error, className, retry }: { error: Explained; className?: string; retry?: ReactNode }) {
  return (
    <Notice
      tone={error.tone === "pending" ? "pending" : error.tone === "warning" ? "warning" : "error"}
      title={error.title}
      className={className}
      live
      action={
        error.action || retry ? (
          <div className="flex flex-wrap gap-2">
            {retry}
            {error.action ? <Link href={error.action.href} className="inline-flex h-9 items-center rounded-full bg-white px-4 text-[0.85rem] font-semibold text-ink-950 ring-1 ring-black/10 hover:bg-white/80">{error.action.label}</Link> : null}
          </div>
        ) : undefined
      }
    >
      {error.message}
      {error.reference ? <span className="mt-1 block text-[0.8rem] opacity-80">Reference: <code className="font-mono">{error.reference}</code></span> : null}
    </Notice>
  );
}

/** Full-card state for a failed page-level load. */
export function ErrorState({ error, retry }: { error: Explained; retry?: ReactNode }) {
  const pending = error.tone === "pending";
  return (
    <Card className="px-6 py-10 text-center sm:px-10">
      <span className={cn("mx-auto grid size-12 place-items-center rounded-2xl ring-1", pending ? "bg-[#fff6dc] text-[#7a5200] ring-honey-400/50" : "bg-coral-50 text-coral-600 ring-coral-600/20")}>
        {pending ? <IconClock className="size-5" /> : <IconX className="size-5" />}
      </span>
      <h2 className="mt-4 font-display text-[1.15rem] font-bold tracking-[-0.02em] text-ink-950">{error.title}</h2>
      <p className="mx-auto mt-1.5 max-w-md text-[0.925rem] leading-relaxed text-ink-700">{error.message}</p>
      {error.action || retry ? (
        <div className="mt-5 flex flex-wrap justify-center gap-2">
          {retry}
          {error.action ? <Link href={error.action.href} className="inline-flex h-10 items-center rounded-full bg-violet-700 px-5 text-[0.875rem] font-semibold text-white hover:bg-violet-800">{error.action.label}</Link> : null}
        </div>
      ) : null}
    </Card>
  );
}

/* ───────── Empty states ───────── */
export function EmptyState({ title, children, actions, mascot, icon, compact }: { title: string; children?: ReactNode; actions?: ReactNode; mascot?: "send" | "hero"; icon?: ReactNode; compact?: boolean }) {
  return (
    <div className={cn("relative overflow-hidden text-center", compact ? "px-5 py-8" : "px-6 py-10 sm:py-12")}>
      {mascot ? (
        <div className="relative mx-auto mb-4 w-[132px] sm:w-[150px]">
          <div aria-hidden="true" className="absolute inset-x-2 bottom-1 h-5 rounded-[50%] bg-[radial-gradient(closest-side,rgba(109,74,255,0.25),transparent)]" />
          <Image src={mascot === "send" ? "/images/mascot-send.png" : "/images/mascot-hero.png"} alt="" width={300} height={300} sizes="150px" className="relative h-auto w-full" />
        </div>
      ) : icon ? (
        <span className="mx-auto mb-3 grid size-11 place-items-center rounded-2xl bg-lavender-50 text-violet-700 ring-1 ring-lavender-200">{icon}</span>
      ) : null}
      <h3 className="font-display text-[1.08rem] font-bold tracking-[-0.02em] text-ink-950">{title}</h3>
      {children ? <div className="mx-auto mt-1.5 max-w-md text-[0.9rem] leading-relaxed text-ink-700">{children}</div> : null}
      {actions ? <div className="mt-5 flex flex-wrap justify-center gap-2">{actions}</div> : null}
    </div>
  );
}

/* ───────── Skeletons ───────── */
export function Skeleton({ className }: { className?: string }) {
  return <div aria-hidden="true" className={cn("animate-pulse rounded-lg bg-lavender-100/80 motion-reduce:animate-none", className)} />;
}

export function PageSkeleton({ cards = 3, rows = 5, aside = false }: { cards?: number; rows?: number; aside?: boolean }) {
  return (
    <div role="status" aria-live="polite" aria-label="Loading" className="grid gap-6">
      <span className="sr-only">Loading…</span>
      <div className="grid gap-2">
        <Skeleton className="h-8 w-56" />
        <Skeleton className="h-4 w-80 max-w-full" />
      </div>
      {cards ? (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {Array.from({ length: cards }).map((_, i) => (
            <Card key={i} as="div" className="grid gap-3 p-5">
              <Skeleton className="h-4 w-32" />
              <Skeleton className="h-7 w-20" />
              <Skeleton className="h-2 w-full" />
            </Card>
          ))}
        </div>
      ) : null}
      <div className={cn("grid gap-6", aside && "xl:grid-cols-[minmax(0,1fr)_320px]")}>
        <Card as="div" className="grid gap-4 p-5">
          {Array.from({ length: rows }).map((_, i) => (
            <div key={i} className="flex items-center gap-3">
              <Skeleton className="size-10 shrink-0 rounded-xl" />
              <div className="grid flex-1 gap-2">
                <Skeleton className="h-4 w-1/2" />
                <Skeleton className="h-3 w-1/3" />
              </div>
              <Skeleton className="h-6 w-16 rounded-full" />
            </div>
          ))}
        </Card>
        {aside ? <Card as="div" className="h-64 p-5"><Skeleton className="h-full w-full" /></Card> : null}
      </div>
    </div>
  );
}

/* ───────── Misc ───────── */
export function DefinitionRow({ term, children }: { term: ReactNode; children: ReactNode }) {
  return (
    <div className="grid gap-1 py-3 sm:grid-cols-[180px_minmax(0,1fr)] sm:gap-4">
      <dt className="text-[0.85rem] font-medium text-ink-500">{term}</dt>
      <dd className="min-w-0 text-[0.925rem] text-ink-950 [overflow-wrap:anywhere]">{children}</dd>
    </div>
  );
}

export function StatusIcon({ status }: { status: "active" | "paused" | "draft" }) {
  if (status === "active") return <IconCheck className="size-3.5" strokeWidth={2.6} aria-hidden="true" />;
  if (status === "paused") return <IconPause className="size-3.5" aria-hidden="true" />;
  return <IconClock className="size-3.5" aria-hidden="true" />;
}

export const primaryBtn = "inline-flex h-10 items-center justify-center gap-2 whitespace-nowrap rounded-full bg-violet-700 px-4.5 text-[0.875rem] font-semibold text-white shadow-[0_1px_0_rgb(255_255_255/0.25)_inset,0_10px_22px_-12px_rgb(91_54_242/0.75)] transition-colors hover:bg-violet-800 disabled:pointer-events-none disabled:opacity-60";
export const secondaryBtn = "inline-flex h-10 items-center justify-center gap-2 whitespace-nowrap rounded-full border border-line-strong bg-white px-4 text-[0.875rem] font-semibold text-ink-950 shadow-[0_1px_2px_rgb(14_11_43/0.05)] transition-colors hover:border-violet-400 hover:text-violet-800 disabled:pointer-events-none disabled:opacity-60";
export const dangerBtn = "inline-flex h-10 items-center justify-center gap-2 whitespace-nowrap rounded-full bg-coral-600 px-4 text-[0.875rem] font-semibold text-white transition-colors hover:bg-[#c12f4f] disabled:pointer-events-none disabled:opacity-60";
export const dangerOutlineBtn = "inline-flex h-10 items-center justify-center gap-2 whitespace-nowrap rounded-full border border-coral-600/35 bg-white px-4 text-[0.875rem] font-semibold text-coral-600 transition-colors hover:bg-coral-50 disabled:pointer-events-none disabled:opacity-60";
export const ghostBtn = "inline-flex h-10 items-center justify-center gap-2 whitespace-nowrap rounded-full px-3.5 text-[0.875rem] font-semibold text-ink-800 transition-colors hover:bg-lavender-50 hover:text-violet-800 disabled:pointer-events-none disabled:opacity-60";
