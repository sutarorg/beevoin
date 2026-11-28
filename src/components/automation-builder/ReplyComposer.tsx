"use client";

import { useId, useState } from "react";
import type { ValidationIssue } from "@/lib/api/dashboard-contracts";
import { checkLink, composeReply, replyRules, utf8Bytes } from "@/lib/automation/message";
import { issueCopy } from "@/lib/automation/validate";
import { IconLink, IconX } from "@/components/ui/Icons";
import { cn } from "@/lib/cn";

const control = "block w-full min-w-0 rounded-xl border border-line-strong bg-white px-3.5 text-[0.95rem] text-ink-950 placeholder:text-ink-300 focus:outline-none focus-visible:border-violet-600 focus-visible:ring-4 focus-visible:ring-violet-600/15 aria-[invalid=true]:border-coral-600";

export function ReplyComposer({ text, links, issues, showErrors, onText, onLinks, locked }: {
  text: string;
  links: string[];
  issues: ValidationIssue[];
  showErrors: boolean;
  onText: (v: string) => void;
  onLinks: (v: string[]) => void;
  locked?: boolean;
}) {
  const uid = useId();
  const [touched, setTouched] = useState<Record<number, boolean>>({});
  const [textTouched, setTextTouched] = useState(false);
  const bytes = utf8Bytes(composeReply(text, links));
  const over = bytes > replyRules.maxBytes;
  const pct = Math.min(100, (bytes / replyRules.maxBytes) * 100);
  const textErr = (showErrors || textTouched) && !text.trim() ? issueCopy.reply_text_required : over ? issueCopy.reply_too_long : null;
  const linkIssue = (i: number) => issues.find((x) => x.field === "reply_links" && x.index === i && x.severity === "error");

  const setLink = (i: number, v: string) => onLinks(links.map((l, n) => (n === i ? v : l)));
  const normaliseLink = (i: number) => {
    setTouched((t) => ({ ...t, [i]: true }));
    const raw = links[i];
    if (!raw?.trim()) return;
    const r = checkLink(raw, links.slice(0, i));
    if (r.url !== raw) setLink(i, r.url);
  };
  const removeLink = (i: number) => {
    onLinks(links.filter((_, n) => n !== i));
    setTouched((t) => Object.fromEntries(Object.entries(t).filter(([k]) => Number(k) !== i).map(([k, v]) => [Number(k) > i ? Number(k) - 1 : Number(k), v])));
  };

  return (
    <div className="grid gap-6">
      <div className="grid gap-1.5">
        <div className="flex items-baseline justify-between gap-3">
          <label htmlFor={`${uid}-text`} className="text-[0.875rem] font-semibold text-ink-950">Message</label>
          <span id={`${uid}-count`} className={cn("text-[0.8rem] tabular-nums", over ? "font-semibold text-coral-600" : bytes > replyRules.maxBytes * 0.9 ? "font-semibold text-ink-800" : "text-ink-500")} aria-live="polite">
            {bytes.toLocaleString("en-IN")} / {replyRules.maxBytes.toLocaleString("en-IN")} bytes
          </span>
        </div>
        <textarea
          id={`${uid}-text`}
          value={text}
          onChange={(e) => onText(e.target.value)}
          onBlur={() => setTextTouched(true)}
          rows={6}
          disabled={locked}
          placeholder="Hi! Thanks for your comment — here’s the guide you asked for."
          aria-invalid={textErr ? true : undefined}
          aria-describedby={`${uid}-count ${uid}-hint${textErr ? ` ${uid}-err` : ""}`}
          className={cn(control, "min-h-36 resize-y py-3 leading-relaxed")}
        />
        <div className="h-1 overflow-hidden rounded-full bg-lavender-100" aria-hidden="true">
          <div className={cn("h-full rounded-full transition-[width]", over ? "bg-coral-600" : pct > 90 ? "bg-honey-500" : "bg-violet-600")} style={{ width: `${pct}%` }} />
        </div>
        {textErr ? <p id={`${uid}-err`} className="text-[0.825rem] font-medium text-coral-600">{textErr}</p> : null}
        <p id={`${uid}-hint`} className="text-[0.8125rem] text-ink-500">
          Instagram allows {replyRules.maxBytes.toLocaleString("en-IN")} bytes per message, links included. Most English letters use 1 byte; emoji and Indian-language characters use 3–4 bytes each.
        </p>
      </div>

      <div className="grid gap-2.5">
        <div className="flex items-baseline justify-between gap-3">
          <p className="text-[0.875rem] font-semibold text-ink-950">Links <span className="font-normal text-ink-500">(optional)</span></p>
          <span className="text-[0.8rem] tabular-nums text-ink-500">{links.length} of {replyRules.maxLinks}</span>
        </div>
        {links.map((l, i) => {
          const issue = linkIssue(i);
          const showIssue = issue && (touched[i] || showErrors);
          const id = `${uid}-link-${i}`;
          return (
            <div key={i} className="grid gap-1">
              <label htmlFor={id} className="sr-only">Link {i + 1}</label>
              <div className="flex gap-2">
                <div className="relative min-w-0 flex-1">
                  <IconLink className="pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-ink-300" aria-hidden="true" />
                  <input
                    id={id}
                    type="url"
                    inputMode="url"
                    value={l}
                    onChange={(e) => setLink(i, e.target.value)}
                    onBlur={() => normaliseLink(i)}
                    disabled={locked}
                    placeholder="https://example.com/guide"
                    autoComplete="url"
                    autoCapitalize="none"
                    spellCheck={false}
                    aria-invalid={showIssue ? true : undefined}
                    aria-describedby={showIssue ? `${id}-err` : undefined}
                    className={cn(control, "h-12 pl-10")}
                  />
                </div>
                <button type="button" onClick={() => removeLink(i)} disabled={locked} aria-label={`Remove link ${i + 1}`} className="grid size-12 shrink-0 place-items-center rounded-xl text-ink-500 ring-1 ring-inset ring-line-strong hover:text-coral-600">
                  <IconX className="size-4" aria-hidden="true" />
                </button>
              </div>
              {showIssue ? <p id={`${id}-err`} className="text-[0.825rem] font-medium text-coral-600">{issueCopy[issue.code]}</p> : null}
            </div>
          );
        })}
        {links.length < replyRules.maxLinks ? (
          <button type="button" onClick={() => onLinks([...links, ""])} disabled={locked} className="inline-flex h-10 w-fit items-center gap-1.5 rounded-full px-3 text-[0.875rem] font-semibold text-violet-800 hover:bg-lavender-50">
            <span aria-hidden="true">+</span> Add a link
          </button>
        ) : null}
        <p className="text-[0.8125rem] text-ink-500">Secure https:// links only. Each link goes on its own line below your message.</p>
      </div>

      <p className="rounded-xl bg-lavender-50 px-3.5 py-3 text-[0.8125rem] leading-relaxed text-ink-700">
        Beevo sends <span className="font-semibold text-ink-950">one private message</span> per matching comment — text and links only. No images, buttons, follow-ups or public comment replies.
      </p>
    </div>
  );
}
