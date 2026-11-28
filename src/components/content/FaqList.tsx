import { Markdown } from "@/components/content/Markdown";
import type { FaqItem } from "@/content/faq";

export function FaqList({ items }: { items: FaqItem[] }) {
  return (
    <div className="divide-y divide-line overflow-hidden rounded-[20px] border border-line bg-white">
      {items.map((item) => (
        <details key={item.q} className="group">
          <summary className="flex cursor-pointer list-none items-start justify-between gap-4 px-5 py-4 text-left font-semibold text-ink-950 transition-colors hover:bg-mist sm:px-6 sm:py-5 [&::-webkit-details-marker]:hidden">
            <span className="text-[0.98rem] leading-snug">{item.q}</span>
            <span aria-hidden="true" className="mt-0.5 grid size-6 shrink-0 place-items-center rounded-full bg-lavender-50 text-violet-700 ring-1 ring-lavender-200 transition-transform duration-200 group-open:rotate-45">
              <svg viewBox="0 0 12 12" className="size-3"><path d="M6 1.5v9M1.5 6h9" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" /></svg>
            </span>
          </summary>
          <div className="px-5 pb-5 sm:px-6">
            <Markdown source={item.a} className="prose-beevo !text-[0.95rem] !leading-relaxed max-w-[64ch]" />
          </div>
        </details>
      ))}
    </div>
  );
}
