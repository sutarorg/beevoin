import { composeReply, linkify, replyRules, utf8Bytes } from "@/lib/automation/message";
import { IconInfo } from "@/components/ui/Icons";
import { cn } from "@/lib/cn";

/**
 * Draft preview of the one private reply. Deliberately NOT styled as a delivered chat message:
 * dashed outline, a “Preview · not sent” label, no timestamps, ticks or read states.
 */
export function ReplyPreview({ username, text, links, compact }: { username: string | null; text: string; links: string[]; compact?: boolean }) {
  const message = composeReply(text, links);
  const bytes = utf8Bytes(message);
  return (
    <figure className="min-w-0" aria-label="Preview of the private reply. Not sent.">
      <figcaption className="flex items-center justify-between gap-2">
        <span className="text-[0.8rem] font-semibold text-ink-700">Message preview</span>
        <span className="inline-flex items-center gap-1 rounded-full bg-honey-300/40 px-2 py-0.5 text-[0.7rem] font-semibold uppercase tracking-[0.06em] text-ink-800">
          <span className="size-1.5 rounded-full bg-honey-500" aria-hidden="true" />
          Preview · not sent
        </span>
      </figcaption>
      <div className={cn("mt-2 rounded-2xl border border-dashed border-violet-400/60 bg-[repeating-linear-gradient(135deg,#fbfaff_0,#fbfaff_10px,#f6f3ff_10px,#f6f3ff_20px)] p-3.5", compact ? "" : "sm:p-4")}>
        <p className="text-[0.75rem] font-medium text-ink-500">Private reply from {username ? <span className="font-semibold text-ink-700">@{username}</span> : "your account"}</p>
        <div className="mt-2 rounded-xl bg-white px-3.5 py-2.5 text-[0.9rem] leading-relaxed text-ink-950 ring-1 ring-line">
          {message ? (
            <p className="whitespace-pre-wrap [overflow-wrap:anywhere]">
              {linkify(message).map((p, i) => (p.href ? <span key={i} className="font-medium text-violet-700 underline underline-offset-2">{p.text}</span> : <span key={i}>{p.text}</span>))}
            </p>
          ) : (
            <p className="text-ink-500">Your message will appear here as you type.</p>
          )}
        </div>
        <p className={cn("mt-2 text-right text-[0.75rem] tabular-nums", bytes > replyRules.maxBytes ? "font-semibold text-coral-600" : "text-ink-500")}>
          {bytes.toLocaleString("en-IN")} / {replyRules.maxBytes.toLocaleString("en-IN")} bytes
        </p>
      </div>
      <p className="mt-2 flex items-start gap-1.5 text-[0.75rem] leading-snug text-ink-500">
        <IconInfo className="mt-px size-3.5 shrink-0" aria-hidden="true" />
        Sent once per matching comment. Instagram adds a link to the post they commented on. People who don’t follow you find it in message requests.
      </p>
    </figure>
  );
}
