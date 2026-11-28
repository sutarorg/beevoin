import { quoteName } from "@/lib/dashboard/format";
import Link from "next/link";
import type { AutomationConflict, ValidationIssue } from "@/lib/api/dashboard-contracts";
import { fieldStep, issueCopy, STEPS, type StepId } from "@/lib/automation/validate";
import { IconInfo } from "@/components/ui/Icons";
import { cn } from "@/lib/cn";

const linkBtn = "inline-flex h-8 shrink-0 items-center rounded-full bg-white px-3 text-[0.8rem] font-semibold text-violet-800 ring-1 ring-inset ring-violet-400/50 hover:bg-lavender-50";

/** Lists validation issues (client pre-check or backend) with a way to jump to the step that fixes each one. */
export function IssueList({ issues, conflicts = [], onFix, title, tone = "error", id }: {
  issues: ValidationIssue[];
  conflicts?: AutomationConflict[];
  onFix?: (step: StepId) => void;
  title: string;
  tone?: "error" | "warning";
  id?: string;
}) {
  const shown = dedupe(issues);
  if (!shown.length && !conflicts.length) return null;
  return (
    <div id={id} tabIndex={-1} role="alert" className={cn("rounded-2xl border p-4 outline-none", tone === "error" ? "border-coral-600/30 bg-coral-50" : "border-honey-400/60 bg-honey-300/20")}>
      <p className="flex items-center gap-2 text-[0.9rem] font-semibold text-ink-950">
        <IconInfo className={cn("size-4 shrink-0", tone === "error" ? "text-coral-600" : "text-ink-800")} aria-hidden="true" strokeWidth={2.2} />
        {title}
      </p>
      <ul className="mt-2.5 grid gap-2">
        {shown.map((i, n) => {
          const step = fieldStep[i.field];
          return (
            <li key={`${i.code}-${i.index ?? n}`} className="flex flex-col gap-2 rounded-xl bg-white/80 p-3 sm:flex-row sm:items-center sm:justify-between">
              <span className="min-w-0 text-[0.875rem] text-ink-800 [overflow-wrap:anywhere]">
                <span className="mr-1.5 text-[0.75rem] font-semibold uppercase tracking-[0.06em] text-ink-500">{STEPS.find((s) => s.id === step)?.label}</span>
                {i.code in issueCopy ? issueCopy[i.code] : i.message}
                {i.severity === "warning" ? <span className="ml-1 text-ink-500">(warning)</span> : null}
              </span>
              {i.field === "plan" ? (
                <Link href="/dashboard/billing#plans" className={linkBtn}>View plans</Link>
              ) : onFix && i.field === "name" ? (
                <button type="button" className={linkBtn} onClick={() => { onFix(step); requestAnimationFrame(() => document.querySelector<HTMLInputElement>('[data-builder-field="name"]')?.focus()); }}>Edit name</button>
              ) : onFix && i.field !== "conflict" ? <button type="button" className={linkBtn} onClick={() => onFix(step)}>Edit {STEPS.find((s) => s.id === step)?.label.toLowerCase()}</button> : null}
            </li>
          );
        })}
        {conflicts.map((c) => (
          <li key={c.automationId} className="grid gap-2 rounded-xl bg-white/80 p-3">
            <p className="text-[0.875rem] text-ink-800 [overflow-wrap:anywhere]">
              <span className="font-semibold text-ink-950">{quoteName(c.automationName)}</span> is active on the same post and {c.reason === "any_comment_overlap" ? "one of the two automations replies to every comment" : <>also replies to {c.overlappingKeywords.map((k, i) => <span key={k}>{i ? ", " : ""}<span className="font-semibold">“{k}”</span></span>)}</>}. One comment can only get one private reply.
            </p>
            <p className="text-[0.8rem] text-ink-500">
              Fix it by {c.reason === "any_comment_overlap" ? "using different keywords on both automations, or pausing the other one" : "removing the shared keywords here or there, or pausing the other automation"}.
            </p>
            <div className="flex flex-wrap gap-2">
              {onFix ? <button type="button" className={linkBtn} onClick={() => onFix(c.reason === "any_comment_overlap" ? "trigger" : "keywords")}>Change {c.reason === "any_comment_overlap" ? "trigger" : "keywords"}</button> : null}
              <Link href={`/dashboard/automations/${c.automationId}`} target="_blank" className={linkBtn}>Open {quoteName(truncate(c.automationName, 24))} ↗</Link>
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
}

function dedupe(issues: ValidationIssue[]) {
  const seen = new Set<string>();
  return issues.filter((i) => {
    if (i.code === "automation_conflict") return false; // shown through `conflicts`
    const k = `${i.code}:${i.index ?? ""}`;
    if (seen.has(k)) return false;
    seen.add(k);
    return true;
  });
}

const truncate = (s: string, n: number) => ([...s].length > n ? `${[...s].slice(0, n - 1).join("")}…` : s);
