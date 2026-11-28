import Link from "next/link";
import type { ReactNode } from "react";
import { Card } from "@/components/dashboard/ui";
import { cn } from "@/lib/cn";

export interface Column<T> {
  key: string;
  header: string;
  cell: (row: T) => ReactNode;
  className?: string;
  /** Sort values (from the toolbar) that order by this column, for aria-sort. */
  sort?: { asc?: string; desc?: string };
  /** Mobile card placement: the title line, a badge beside the title, a labelled field, or hidden. */
  mobile?: "primary" | "badge" | "field" | "hidden";
}

/**
 * Semantic table at ≥1024px inside a keyboard-scrollable region with a fixed minimum width
 * (columns never squeeze into unreadability), and labelled cards below 1024px.
 */
export function DataTable<T>({
  caption,
  rows,
  columns,
  rowKey,
  currentSort,
  minWidth = 960,
  selected,
  rowLink,
}: {
  caption: string;
  rows: T[];
  columns: Column<T>[];
  rowKey: (r: T) => string;
  currentSort?: string;
  minWidth?: number;
  selected?: string;
  /** Optional link for the mobile card title area. */
  rowLink?: (r: T) => { href: string; label: string };
}) {
  const ariaSort = (c: Column<T>) => (!c.sort ? undefined : currentSort && c.sort.asc === currentSort ? "ascending" : currentSort && c.sort.desc === currentSort ? "descending" : "none");
  const primary = columns.find((c) => c.mobile === "primary") ?? columns[0];
  const badges = columns.filter((c) => c.mobile === "badge");
  const fields = columns.filter((c) => c !== primary && (c.mobile ?? "field") === "field");

  return (
    <>
      <Card as="div" className="hidden overflow-hidden lg:block">
        <div role="region" aria-label={caption} tabIndex={0} className="relative overflow-x-auto focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-violet-600">
          <table className="w-full text-left" style={{ minWidth }}>
            <caption className="sr-only">{caption}</caption>
            <thead className="border-b border-line bg-mist text-[0.72rem] font-semibold uppercase tracking-[0.06em] text-ink-500">
              <tr>
                {columns.map((c, i) => (
                  <th key={c.key} scope="col" aria-sort={ariaSort(c)} className={cn("whitespace-nowrap py-3", i === 0 ? "sticky left-0 z-[1] bg-mist pl-5 pr-3 shadow-[1px_0_0_var(--color-line)]" : i === columns.length - 1 ? "pl-3 pr-5" : "px-3", c.className)}>
                    {c.header}
                    {ariaSort(c) === "ascending" ? <span aria-hidden="true"> ↑</span> : ariaSort(c) === "descending" ? <span aria-hidden="true"> ↓</span> : null}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {rows.map((r) => {
                const k = rowKey(r);
                return (
                  <tr key={k} aria-current={selected === k ? "true" : undefined} className={cn("align-top transition-colors hover:bg-lavender-50/40", selected === k && "bg-lavender-50/70")}>
                    {columns.map((c, i) => (
                      <td key={c.key} className={cn("py-3 text-[0.85rem] text-ink-800", i === 0 ? cn("sticky left-0 z-[1] pl-5 pr-3 shadow-[1px_0_0_var(--color-line)]", selected === k ? "bg-lavender-50" : "bg-white") : i === columns.length - 1 ? "pl-3 pr-5" : "px-3", c.className)}>
                        {c.cell(r)}
                      </td>
                    ))}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </Card>

      <ul className="grid gap-3 lg:hidden" aria-label={caption}>
        {rows.map((r) => {
          const k = rowKey(r);
          const link = rowLink?.(r);
          return (
            <li key={k}>
              <Card as="article" className={cn("p-4", selected === k && "ring-2 ring-violet-600/40")}>
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="min-w-0 flex-1 text-[0.9rem] [overflow-wrap:anywhere]">{primary.cell(r)}</div>
                  {badges.length ? <div className="flex flex-wrap gap-1.5">{badges.map((b) => <span key={b.key}>{b.cell(r)}</span>)}</div> : null}
                </div>
                {fields.length ? (
                  <dl className="mt-3 grid grid-cols-[repeat(2,minmax(0,1fr))] gap-x-4 gap-y-2.5 border-t border-line pt-3 text-[0.825rem]">
                    {fields.map((f) => (
                      <div key={f.key} className="min-w-0">
                        <dt className="text-[0.72rem] font-semibold uppercase tracking-[0.05em] text-ink-500">{f.header}</dt>
                        <dd className="mt-0.5 min-w-0 text-ink-800 [overflow-wrap:anywhere]">{f.cell(r)}</dd>
                      </div>
                    ))}
                  </dl>
                ) : null}
                {link ? (
                  <div className="mt-3 border-t border-line pt-3">
                    <Link href={link.href} className="inline-flex h-10 items-center rounded-full px-4 text-[0.85rem] font-semibold text-violet-800 ring-1 ring-inset ring-line-strong hover:ring-violet-400">{link.label}</Link>
                  </div>
                ) : null}
              </Card>
            </li>
          );
        })}
      </ul>
    </>
  );
}
