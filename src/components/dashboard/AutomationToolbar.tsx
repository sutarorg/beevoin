"use client";

import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useEffect, useRef, useState, useTransition } from "react";
import { IconSearch } from "@/components/ui/Icons";
import { cn } from "@/lib/cn";
import { Spinner } from "./ConfirmDialog";

const statuses = [
  { value: "", label: "All" },
  { value: "active", label: "Active" },
  { value: "paused", label: "Paused" },
  { value: "draft", label: "Draft" },
];
const sorts = [
  { value: "updated_desc", label: "Recently updated" },
  { value: "created_desc", label: "Newest first" },
  { value: "name_asc", label: "Name (A–Z)" },
];

/** Search / filter / sort are URL state, so results are server-fetched, shareable and survive reloads. */
export function AutomationToolbar() {
  const router = useRouter();
  const pathname = usePathname();
  const sp = useSearchParams();
  const [pending, start] = useTransition();
  const [q, setQ] = useState(sp.get("q") ?? "");
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const status = sp.get("status") ?? "";
  const sort = sp.get("sort") ?? "updated_desc";

  function update(patch: Record<string, string>) {
    const next = new URLSearchParams(sp.toString());
    for (const [k, v] of Object.entries(patch)) {
      if (v) next.set(k, v);
      else next.delete(k);
    }
    next.delete("page");
    next.delete("deleted");
    start(() => router.replace(`${pathname}${next.size ? `?${next}` : ""}`, { scroll: false }));
  }

  useEffect(() => () => {
    if (timer.current) clearTimeout(timer.current);
  }, []);

  return (
    <div className="flex flex-col gap-3 lg:flex-row lg:items-center">
      <form
        role="search"
        onSubmit={(e) => {
          e.preventDefault();
          if (timer.current) clearTimeout(timer.current);
          update({ q: q.trim() });
        }}
        className="relative min-w-0 lg:w-[320px]"
      >
        <label htmlFor="auto-q" className="sr-only">Search automations</label>
        <IconSearch className="pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-ink-500" aria-hidden="true" />
        <input
          id="auto-q"
          type="search"
          value={q}
          maxLength={80}
          placeholder="Search by name or keyword"
          onChange={(e) => {
            const val = e.target.value;
            setQ(val);
            if (timer.current) clearTimeout(timer.current);
            timer.current = setTimeout(() => update({ q: val.trim() }), 350);
          }}
          className="h-11 w-full rounded-full border border-line-strong bg-white pl-10 pr-10 text-[0.9rem] text-ink-950 placeholder:text-ink-500 focus:border-violet-600 focus:outline-none focus:ring-4 focus:ring-violet-600/15"
        />
        {pending ? <Spinner className="absolute right-3.5 top-1/2 -translate-y-1/2 text-violet-600" /> : null}
      </form>

      <div role="group" aria-label="Filter by status" className="-mx-1 flex gap-1 overflow-x-auto px-1 pb-0.5">
        {statuses.map((s) => (
          <button
            key={s.value}
            type="button"
            aria-pressed={status === s.value}
            onClick={() => update({ status: s.value })}
            className={cn(
              "h-9 shrink-0 rounded-full px-3.5 text-[0.85rem] font-semibold transition-colors",
              status === s.value ? "bg-ink-950 text-white" : "bg-white text-ink-700 ring-1 ring-inset ring-line-strong hover:text-violet-800 hover:ring-violet-400",
            )}
          >
            {s.label}
          </button>
        ))}
      </div>

      <div className="flex items-center gap-2 lg:ml-auto">
        <label htmlFor="auto-sort" className="text-[0.85rem] font-medium text-ink-500">Sort</label>
        <select
          id="auto-sort"
          value={sort}
          onChange={(e) => update({ sort: e.target.value === "updated_desc" ? "" : e.target.value })}
          className="h-10 rounded-full border border-line-strong bg-white pl-3.5 pr-8 text-[0.875rem] font-medium text-ink-950 focus:border-violet-600 focus:outline-none focus:ring-4 focus:ring-violet-600/15"
        >
          {sorts.map((s) => <option key={s.value} value={s.value}>{s.label}</option>)}
        </select>
      </div>
    </div>
  );
}
