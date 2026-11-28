"use client";

import Link from "next/link";
import { useState } from "react";
import { IconArrowRight } from "@/components/ui/Icons";
import { cn } from "@/lib/cn";

export interface ArticleCard {
  href: string;
  title: string;
  description: string;
  category: string;
  date: string;
  minutes: number;
}

/** Category filter over a server-rendered list. All articles are in the HTML for crawlers and no-JS users. */
export function ArticleIndex({ items, categories, label }: { items: ArticleCard[]; categories: string[]; label: string }) {
  const [active, setActive] = useState<string>("All");
  const used = categories.filter((c) => items.some((i) => i.category === c));
  const visible = active === "All" ? items : items.filter((i) => i.category === active);

  return (
    <div>
      <div role="group" aria-label={`Filter ${label} by category`} className="flex flex-wrap gap-2">
        {["All", ...used].map((c) => (
          <button
            key={c}
            type="button"
            aria-pressed={active === c}
            onClick={() => setActive(c)}
            className={cn(
              "h-10 rounded-full px-4 text-[0.875rem] font-semibold transition-colors",
              active === c ? "bg-ink-950 text-white" : "bg-white text-ink-700 ring-1 ring-line hover:ring-lavender-300 hover:text-ink-950",
            )}
          >
            {c}
          </button>
        ))}
      </div>
      <p className="sr-only" aria-live="polite">
        {visible.length} {visible.length === 1 ? "article" : "articles"} shown
      </p>
      <ul className="mt-8 grid gap-5 md:grid-cols-2">
        {visible.map((a, i) => (
          <li key={a.href} className={cn(i === 0 && active === "All" && "md:col-span-2")}>
            <Link
              href={a.href}
              className={cn(
                "group flex h-full flex-col rounded-[24px] border border-line bg-white p-6 transition-[border-color,box-shadow,transform] duration-300 hover:-translate-y-0.5 hover:border-lavender-300 hover:shadow-float sm:p-7",
                i === 0 && active === "All" && "md:bg-[radial-gradient(80%_120%_at_100%_0%,#f1ecff,#ffffff_60%)] md:p-9",
              )}
            >
              <span className="flex flex-wrap items-center gap-x-3 gap-y-2 text-[0.8125rem] text-ink-500">
                <span className="whitespace-nowrap rounded-full bg-lavender-50 px-2.5 py-1 font-semibold text-violet-700 ring-1 ring-lavender-200">{a.category}</span>
                <time className="whitespace-nowrap">{a.date}</time>
                <span aria-hidden="true">·</span>
                <span className="whitespace-nowrap">{a.minutes} min read</span>
              </span>
              <span className={cn("mt-4 font-display font-bold tracking-[-0.02em] text-ink-950", i === 0 && active === "All" ? "text-[1.5rem] leading-tight md:text-[1.85rem] md:max-w-[680px]" : "text-[1.2rem] leading-snug")}>
                {a.title}
              </span>
              <span className="mt-2.5 max-w-[640px] text-[0.95rem] leading-relaxed text-ink-700">{a.description}</span>
              <span className="mt-auto inline-flex items-center gap-1.5 pt-5 text-[0.9rem] font-semibold text-violet-700">
                Read article <IconArrowRight className="size-4 transition-transform group-hover:translate-x-0.5" />
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
}
