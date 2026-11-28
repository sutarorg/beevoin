"use client";

import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useEffect, useId, useRef, useState, useTransition } from "react";
import { IconClose, IconSearch } from "@/components/ui/Icons";
import { Spinner } from "@/components/dashboard/ConfirmDialog";
import { cn } from "@/lib/cn";

export interface FilterDef {
  key: string;
  label: string;
  options: { value: string; label: string }[];
}

/** Keys that open an inspector panel; they're cleared whenever the result set changes. */
const PANEL_KEYS = ["event", "entry", "id"];
const selectCls =
  "h-10 w-full min-w-0 rounded-full border border-line-strong bg-white pl-3.5 pr-8 text-[0.85rem] font-medium text-ink-950 focus:border-violet-600 focus:outline-none focus:ring-4 focus:ring-violet-600/15";

/**
 * Search, filters, date range and sort as URL state: results are fetched on the server, links are shareable,
 * and filters survive pagination. Active filters are listed as removable chips.
 */
export function AdminToolbar({
  searchLabel,
  placeholder,
  filters = [],
  sorts,
  defaultSort,
  dates = false,
  locked = [],
}: {
  searchLabel: string;
  placeholder: string;
  filters?: FilterDef[];
  sorts?: { value: string; label: string }[];
  defaultSort?: string;
  dates?: boolean;
  /** Filter keys set by context (e.g. customerId) shown as chips but not editable here. */
  locked?: { key: string; label: string }[];
}) {
  const router = useRouter();
  const pathname = usePathname();
  const sp = useSearchParams();
  const [pending, start] = useTransition();
  const [q, setQ] = useState(sp.get("q") ?? "");
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const uid = useId();
  const [lastQ, setLastQ] = useState(sp.get("q") ?? "");
  const urlQ = sp.get("q") ?? "";
  if (urlQ !== lastQ) {
    setLastQ(urlQ);
    setQ(urlQ);
  }

  function update(patch: Record<string, string>) {
    const next = new URLSearchParams(sp.toString());
    for (const [k, v] of Object.entries(patch)) {
      if (v) next.set(k, v);
      else next.delete(k);
    }
    next.delete("page");
    PANEL_KEYS.forEach((k) => next.delete(k));
    start(() => router.replace(`${pathname}${next.size ? `?${next}` : ""}`, { scroll: false }));
  }

  useEffect(() => () => {
    if (timer.current) clearTimeout(timer.current);
  }, []);

  const chips: { key: string; label: string }[] = [
    ...locked,
    ...filters.flatMap((f) => {
      const v = sp.get(f.key);
      const o = f.options.find((x) => x.value === v);
      return v && o ? [{ key: f.key, label: `${f.label}: ${o.label}` }] : [];
    }),
    ...(dates && sp.get("from") ? [{ key: "from", label: `From ${sp.get("from")}` }] : []),
    ...(dates && sp.get("to") ? [{ key: "to", label: `To ${sp.get("to")}` }] : []),
    ...(urlQ ? [{ key: "q", label: `Search: “${urlQ}”` }] : []),
  ];

  return (
    <div className="grid gap-3">
      <div className="grid grid-cols-[repeat(2,minmax(0,1fr))] gap-x-3 gap-y-2.5 xl:flex xl:flex-wrap xl:items-end">
        <form
          role="search"
          onSubmit={(e) => {
            e.preventDefault();
            if (timer.current) clearTimeout(timer.current);
            update({ q: q.trim() });
          }}
          className="relative col-span-2 min-w-0 xl:w-[300px] xl:flex-none"
        >
          <label htmlFor={`${uid}-q`} className="sr-only">{searchLabel}</label>
          <IconSearch className="pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-ink-500" aria-hidden="true" />
          <input
            id={`${uid}-q`}
            type="search"
            value={q}
            maxLength={120}
            placeholder={placeholder}
            onChange={(e) => {
              const val = e.target.value;
              setQ(val);
              if (timer.current) clearTimeout(timer.current);
              timer.current = setTimeout(() => update({ q: val.trim() }), 400);
            }}
            className="h-10 w-full rounded-full border border-line-strong bg-white pl-10 pr-10 text-[0.875rem] text-ink-950 placeholder:text-ink-500 focus:border-violet-600 focus:outline-none focus:ring-4 focus:ring-violet-600/15"
          />
          {pending ? <Spinner className="absolute right-3.5 top-1/2 -translate-y-1/2 text-violet-600" /> : null}
        </form>

        {filters.map((f) => (
          <div key={f.key} className="grid min-w-0 gap-1 xl:w-[170px]">
            <label htmlFor={`${uid}-${f.key}`} className="text-[0.75rem] font-semibold text-ink-500">{f.label}</label>
            <select id={`${uid}-${f.key}`} value={sp.get(f.key) ?? ""} onChange={(e) => update({ [f.key]: e.target.value })} className={selectCls}>
              <option value="">All</option>
              {f.options.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
            </select>
          </div>
        ))}

        {dates ? (
          <>
            <div className="grid min-w-0 gap-1 xl:w-[160px]">
              <label htmlFor={`${uid}-from`} className="text-[0.75rem] font-semibold text-ink-500">From</label>
              <input id={`${uid}-from`} type="date" value={sp.get("from") ?? ""} max={sp.get("to") ?? undefined} onChange={(e) => update({ from: e.target.value })} className={cn(selectCls, "pr-3")} />
            </div>
            <div className="grid min-w-0 gap-1 xl:w-[160px]">
              <label htmlFor={`${uid}-to`} className="text-[0.75rem] font-semibold text-ink-500">To</label>
              <input id={`${uid}-to`} type="date" value={sp.get("to") ?? ""} min={sp.get("from") ?? undefined} onChange={(e) => update({ to: e.target.value })} className={cn(selectCls, "pr-3")} />
            </div>
          </>
        ) : null}

        {sorts ? (
          <div className="grid min-w-0 gap-1 xl:ml-auto xl:w-[190px]">
            <label htmlFor={`${uid}-sort`} className="text-[0.75rem] font-semibold text-ink-500">Sort</label>
            <select id={`${uid}-sort`} value={sp.get("sort") ?? defaultSort ?? ""} onChange={(e) => update({ sort: e.target.value === defaultSort ? "" : e.target.value })} className={selectCls}>
              {sorts.map((s) => <option key={s.value} value={s.value}>{s.label}</option>)}
            </select>
          </div>
        ) : null}
      </div>

      {chips.length ? (
        <div className="flex flex-wrap items-center gap-1.5" aria-label="Active filters">
          {chips.map((c) => (
            <button
              key={c.key}
              type="button"
              onClick={() => {
                if (c.key === "q") setQ("");
                update({ [c.key]: "" });
              }}
              className="inline-flex h-8 max-w-full items-center gap-1.5 rounded-full bg-lavender-50 pl-3 pr-2 text-[0.8rem] font-semibold text-violet-800 ring-1 ring-inset ring-lavender-200 hover:bg-lavender-100"
              aria-label={`Remove filter ${c.label}`}
            >
              <span className="truncate">{c.label}</span>
              <IconClose className="size-3.5 shrink-0" aria-hidden="true" />
            </button>
          ))}
          {chips.length > 1 ? (
            <button type="button" onClick={() => { setQ(""); start(() => router.replace(pathname, { scroll: false })); }} className="h-8 rounded-full px-2.5 text-[0.8rem] font-semibold text-ink-700 underline decoration-line-strong underline-offset-4 hover:text-violet-800">
              Clear all
            </button>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}
