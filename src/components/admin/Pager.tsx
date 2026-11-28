import Link from "next/link";
import { fmtNum } from "@/lib/dashboard/format";
import { withParams, type SP } from "@/lib/admin/query";
import { cn } from "@/lib/cn";

/** Keeps every active filter and sort; only `page` changes. Inspector params are dropped. */
export function Pager({ page, pageSize, total, base, sp, noun }: { page: number; pageSize: number; total: number; base: string; sp: SP; noun: [string, string] }) {
  const pages = Math.max(1, Math.ceil(total / pageSize));
  const from = total === 0 ? 0 : (page - 1) * pageSize + 1;
  const to = Math.min(total, page * pageSize);
  const href = (p: number) => withParams(base, sp, { page: p > 1 ? p : null, event: null, entry: null, id: null });
  const window = [...new Set([1, page - 1, page, page + 1, pages])].filter((p) => p >= 1 && p <= pages).sort((a, b) => a - b);
  const link = "inline-flex h-10 min-w-10 items-center justify-center rounded-full px-3 text-[0.85rem] font-semibold ring-1 ring-inset";
  return (
    <nav aria-label="Pagination" className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
      <p className="text-[0.85rem] text-ink-500">
        {total === 0 ? `No ${noun[1]}` : `Showing ${fmtNum(from)}–${fmtNum(to)} of ${fmtNum(total)} ${total === 1 ? noun[0] : noun[1]}`}
      </p>
      {pages > 1 ? (
        <ul className="flex flex-wrap items-center gap-1.5">
          <li>{page > 1 ? <Link href={href(page - 1)} className={cn(link, "bg-white text-ink-900 ring-line-strong hover:text-violet-800 hover:ring-violet-400")}>Previous</Link> : <span aria-disabled="true" className={cn(link, "bg-white text-ink-500 opacity-60 ring-line")}>Previous</span>}</li>
          {window.map((p, i) => (
            <li key={p} className="flex items-center gap-1.5">
              {i > 0 && p - window[i - 1] > 1 ? <span aria-hidden="true" className="px-1 text-ink-500">…</span> : null}
              <Link href={href(p)} aria-current={p === page ? "page" : undefined} aria-label={`Page ${p}`} className={cn(link, p === page ? "bg-ink-950 text-white ring-ink-950" : "bg-white text-ink-900 ring-line-strong hover:text-violet-800 hover:ring-violet-400")}>{p}</Link>
            </li>
          ))}
          <li>{page < pages ? <Link href={href(page + 1)} className={cn(link, "bg-white text-ink-900 ring-line-strong hover:text-violet-800 hover:ring-violet-400")}>Next</Link> : <span aria-disabled="true" className={cn(link, "bg-white text-ink-500 opacity-60 ring-line")}>Next</span>}</li>
        </ul>
      ) : null}
    </nav>
  );
}
