"use client";

import type { TriggerType } from "@/lib/api/dashboard-contracts";
import { IconCheck, IconHash, IconReply } from "@/components/ui/Icons";
import { cn } from "@/lib/cn";

const OPTIONS: { value: TriggerType; title: string; body: string; icon: typeof IconHash }[] = [
  { value: "any_comment", title: "Any comment", body: "Reply privately to every comment on this post — once per comment.", icon: IconReply },
  { value: "keyword", title: "Comments with a keyword", body: "Reply only when a comment contains one of your keywords as a whole word or phrase. Not case-sensitive.", icon: IconHash },
];

/** Strict enum: ANY_COMMENT (`any_comment`) or KEYWORD (`keyword`). There are no other trigger types. */
export function TriggerStep({ value, onChange, error, locked }: { value: TriggerType | null; onChange: (v: TriggerType) => void; error?: string; locked?: boolean }) {
  return (
    <div className="grid gap-4">
      <fieldset className="grid grid-cols-[minmax(0,1fr)] gap-3 sm:grid-cols-2" aria-describedby={error ? "trigger-error" : "trigger-note"} disabled={locked}>
        <legend className="sr-only">When should Beevo reply?</legend>
        {OPTIONS.map((o) => {
          const selected = value === o.value;
          const id = `trigger-${o.value}`;
          return (
            <div key={o.value} className={cn("relative flex gap-3 rounded-2xl border p-4 transition-colors", selected ? "border-violet-600 bg-lavender-50 ring-2 ring-violet-600/15" : "border-line-strong bg-white hover:border-violet-400")}>
              <input
                type="radio"
                name="trigger"
                id={id}
                value={o.value}
                checked={selected}
                onChange={() => onChange(o.value)}
                aria-describedby={`${id}-body`}
                className="absolute inset-0 z-10 size-full cursor-pointer appearance-none rounded-2xl opacity-0 focus-visible:opacity-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-violet-600"
              />
              <span className={cn("grid size-10 shrink-0 place-items-center rounded-xl", selected ? "bg-violet-700 text-white" : "bg-lavender-100 text-violet-700")}>
                <o.icon className="size-5" aria-hidden="true" />
              </span>
              <span className="min-w-0">
                <label htmlFor={id} className="flex items-center gap-2 font-semibold text-ink-950">
                  {o.title}
                  {selected ? <IconCheck className="size-4 text-violet-700" strokeWidth={2.4} aria-hidden="true" /> : null}
                </label>
                <span id={`${id}-body`} className="mt-0.5 block text-[0.85rem] leading-snug text-ink-700">{o.body}</span>
              </span>
            </div>
          );
        })}
      </fieldset>
      {error ? <p id="trigger-error" className="text-[0.85rem] font-medium text-coral-600">{error}</p> : null}
      <p id="trigger-note" className="text-[0.8rem] text-ink-500">Either way, each comment gets at most one private reply, and comments from your own account are skipped.</p>
    </div>
  );
}
