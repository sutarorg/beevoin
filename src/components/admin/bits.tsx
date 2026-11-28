import Link from "next/link";
import type { ReactNode } from "react";
import type { CustomerRef, MaskedRef } from "@/lib/api/admin-contracts";
import { IconExternal } from "@/components/ui/Icons";
import { cn } from "@/lib/cn";

/** Compact metric (not oversized): label, value, one line of context. `href` makes it a drill-down. */
export function Metric({ label, value, note, href, tone }: { label: string; value: ReactNode; note?: ReactNode; href?: string; tone?: "danger" | "warning" }) {
  const body = (
    <>
      <p className="text-[0.78rem] font-semibold text-ink-500">{label}</p>
      <p className={cn("mt-1 font-display text-[1.45rem] font-bold leading-none tracking-[-0.02em]", tone === "danger" ? "text-coral-600" : tone === "warning" ? "text-[#7a5200]" : "text-ink-950")}>{value}</p>
      {note ? <p className="mt-1.5 text-[0.78rem] leading-snug text-ink-500">{note}</p> : null}
    </>
  );
  const cls = "block rounded-2xl border border-line bg-white px-4 py-3.5 shadow-[0_1px_2px_rgb(14_11_43/0.04)]";
  const name = typeof value === "string" || typeof value === "number" ? `${label}: ${value}` : label;
  return href ? <Link href={href} aria-label={name} className={cn(cls, "transition-colors hover:border-violet-300")}>{body}</Link> : <div className={cls}>{body}</div>;
}

export function CustomerCell({ c, sub }: { c: CustomerRef; sub?: ReactNode }) {
  return (
    <div className="min-w-0">
      <Link href={`/admin/customers/${encodeURIComponent(c.id)}`} className="block truncate font-semibold text-ink-950 hover:text-violet-800">{c.name ?? c.email}</Link>
      <p className="truncate text-[0.78rem] text-ink-500">{c.name ? c.email : sub ?? null}{c.name && sub ? <> · {sub}</> : null}</p>
    </div>
  );
}

/** Masked provider reference; links out only to https URLs supplied by the backend. */
export function ProviderRef({ r }: { r: MaskedRef | null }) {
  if (!r) return <span className="text-ink-500">—</span>;
  const safe = r.url && /^https:\/\//.test(r.url) ? r.url : null;
  return safe ? (
    <a href={safe} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 font-mono text-[0.78rem] text-violet-700 hover:underline">
      {r.display}
      <IconExternal className="size-3.5" aria-hidden="true" />
      <span className="sr-only">(opens provider dashboard in a new tab)</span>
    </a>
  ) : (
    <span className="font-mono text-[0.78rem] text-ink-700">{r.display}</span>
  );
}

export function Money({ amount, currency }: { amount: number; currency: string }) {
  let text: string;
  try {
    text = new Intl.NumberFormat("en-IN", { style: "currency", currency, minimumFractionDigits: 2 }).format(amount / 100);
  } catch {
    text = `${(amount / 100).toFixed(2)} ${currency}`;
  }
  return <span className="whitespace-nowrap tabular-nums">{text}</span>;
}

export function SectionHeading({ id, title, description, action }: { id?: string; title: string; description?: ReactNode; action?: ReactNode }) {
  return (
    <div className="flex flex-wrap items-end justify-between gap-2">
      <div className="min-w-0">
        <h2 id={id} className="font-display text-[1.02rem] font-bold tracking-[-0.015em] text-ink-950">{title}</h2>
        {description ? <p className="mt-0.5 text-[0.84rem] text-ink-500">{description}</p> : null}
      </div>
      {action}
    </div>
  );
}

/** Two-column layout: list + sticky inspector at ≥1536px; below that the inspector stacks above the list (full width). */
export function SplitView({ list, panel }: { list: ReactNode; panel: ReactNode | null }) {
  if (!panel) return <>{list}</>;
  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-5 2xl:grid-cols-[minmax(0,1fr)_440px] 2xl:items-start">
      <div className="order-2 min-w-0 2xl:order-1">{list}</div>
      <div className="order-1 min-w-0 2xl:sticky 2xl:top-24 2xl:order-2">{panel}</div>
    </div>
  );
}
