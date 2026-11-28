"use client";

import { useId, useRef, useState, type KeyboardEvent } from "react";
import type { TriggerType, ValidationIssue } from "@/lib/api/dashboard-contracts";
import { checkKeyword, codePointLength, keywordRules, matchComment, normalizeKeyword, redundantKeywords, splitKeywordInput } from "@/lib/automation/keywords";
import { issueCopy } from "@/lib/automation/validate";
import { IconCheck, IconX } from "@/components/ui/Icons";
import { cn } from "@/lib/cn";
import { secondaryBtn } from "@/components/dashboard/ui";

const control = "block h-12 w-full min-w-0 rounded-xl border border-line-strong bg-white px-3.5 text-[0.95rem] text-ink-950 placeholder:text-ink-300 focus:outline-none focus-visible:border-violet-600 focus-visible:ring-4 focus-visible:ring-violet-600/15 aria-[invalid=true]:border-coral-600";

export function KeywordEditor({ trigger, keywords, issues, showErrors, onAdd, onRemove, onUseKeywords, locked }: {
  trigger: TriggerType | null;
  keywords: string[];
  issues: ValidationIssue[];
  showErrors: boolean;
  onAdd: (k: string[]) => void;
  onRemove: (i: number) => void;
  onUseKeywords: () => void;
  locked?: boolean;
}) {
  const [input, setInput] = useState("");
  const [inputError, setInputError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [sample, setSample] = useState("");
  const inputRef = useRef<HTMLInputElement>(null);
  const uid = useId();

  if (trigger !== "keyword")
    return (
      <div className="grid gap-3 rounded-2xl border border-dashed border-line-strong bg-mist p-5">
        <p className="font-semibold text-ink-950">Keywords aren’t needed</p>
        <p className="text-[0.9rem] text-ink-700">This automation replies to any comment, so there’s nothing to set up here.{keywords.length ? ` Your ${keywords.length} saved keyword${keywords.length === 1 ? " is" : "s are"} kept in case you switch back, but won’t be used.` : ""}</p>
        <button type="button" onClick={onUseKeywords} disabled={locked} className={cn(secondaryBtn, "w-full sm:w-fit")}>Use keywords instead</button>
      </div>
    );

  const add = (raw: string) => {
    const parts = splitKeywordInput(raw);
    if (!parts.length) {
      setInputError(issueCopy.keyword_empty);
      return;
    }
    const accepted: string[] = [];
    const rejected: string[] = [];
    let firstProblem: string | null = null;
    for (const p of parts) {
      const r = checkKeyword(p, [...keywords, ...accepted]);
      if (r.ok) accepted.push(r.keyword);
      else {
        rejected.push(p);
        firstProblem ??= r.problem === "keyword_duplicate" ? `“${r.keyword}” is already added.` : issueCopy[r.problem];
      }
    }
    if (accepted.length) onAdd(accepted);
    setInput(rejected.join(", "));
    setInputError(firstProblem);
    setNotice(accepted.length ? `Added ${accepted.map((k) => `“${k}”`).join(", ")}.` : null);
    inputRef.current?.focus();
  };

  const onKey = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "Enter" || (e.key === "," && !e.nativeEvent.isComposing)) {
      e.preventDefault();
      add(input);
    } else if (e.key === "Backspace" && !input && keywords.length) {
      // Backspace in an empty field removes the last keyword (announced below).
      setNotice(`Removed “${keywords[keywords.length - 1]}”.`);
      onRemove(keywords.length - 1);
    }
  };

  const listErrors = issues.filter((i) => i.field === "keywords" && i.severity === "error");
  const redundant = redundantKeywords(keywords);
  const preview = normalizeKeyword(input);
  const matched = sample.trim() ? matchComment(sample, keywords) : null;
  const full = keywords.length >= keywordRules.maxCount;

  return (
    <div className="grid gap-5">
      <div className="grid gap-1.5">
        <div className="flex items-baseline justify-between gap-3">
          <label htmlFor={`${uid}-kw`} className="text-[0.875rem] font-semibold text-ink-950">Add a keyword or phrase</label>
          <span className={cn("text-[0.8rem] tabular-nums", full ? "font-semibold text-ink-800" : "text-ink-500")}>{keywords.length} of {keywordRules.maxCount}</span>
        </div>
        <div className="flex gap-2">
          <input
            ref={inputRef}
            id={`${uid}-kw`}
            value={input}
            onChange={(e) => {
              setInput(e.target.value);
              setInputError(null);
            }}
            onKeyDown={onKey}
            onPaste={(e) => {
              const text = e.clipboardData.getData("text");
              if (/[,\n]/.test(text)) {
                e.preventDefault();
                add(`${input}${text}`);
              }
            }}
            disabled={full || locked}
            enterKeyHint="done"
            autoComplete="off"
            autoCapitalize="none"
            spellCheck={false}
            placeholder={full ? "Keyword limit reached" : "e.g. guide, price list"}
            aria-invalid={inputError ? true : undefined}
            aria-describedby={`${uid}-kw-hint${inputError ? ` ${uid}-kw-err` : ""}`}
            className={control}
          />
          <button type="button" onClick={() => add(input)} disabled={full || locked} className={cn(secondaryBtn, "h-12 shrink-0 px-5")}>Add</button>
        </div>
        {inputError ? <p id={`${uid}-kw-err`} className="text-[0.825rem] font-medium text-coral-600">{inputError}</p> : null}
        <p id={`${uid}-kw-hint`} className="text-[0.8125rem] text-ink-500">
          Press Enter or comma to add. Paste a comma-separated list to add several. Up to {keywordRules.maxLength} characters each.
          {preview && preview !== input.trim() && !input.includes(",") ? <> Saved as <span className="font-semibold text-ink-800">“{preview}”</span>.</> : null}
          {input && codePointLength(preview) > keywordRules.maxLength ? <span className="font-semibold text-coral-600"> {codePointLength(preview)}/{keywordRules.maxLength}</span> : null}
        </p>
      </div>

      <div className="grid gap-2">
        <p className="text-[0.875rem] font-semibold text-ink-950" id={`${uid}-list`}>Your keywords</p>
        {keywords.length ? (
          <ul className="flex flex-wrap gap-2" aria-labelledby={`${uid}-list`}>
            {keywords.map((k, i) => {
              const bad = listErrors.some((e) => e.index === i);
              const red = redundant.find((r) => r.keyword === k);
              return (
                <li key={`${k}-${i}`} className={cn("inline-flex min-w-0 max-w-full items-center gap-1 rounded-full py-1 pl-3 pr-1 text-[0.875rem] font-semibold ring-1 ring-inset", bad ? "bg-coral-50 text-coral-600 ring-coral-600/40" : red ? "bg-honey-300/25 text-ink-800 ring-honey-400" : "bg-lavender-100 text-violet-800 ring-violet-400/40")}>
                  <span className="min-w-0 [overflow-wrap:anywhere]">{k}</span>
                  {red ? <span className="sr-only"> (already covered by “{red.coveredBy}”)</span> : null}
                  <button type="button" onClick={() => { setNotice(`Removed “${k}”.`); onRemove(i); }} disabled={locked} aria-label={`Remove keyword ${k}`} className="grid size-7 shrink-0 place-items-center rounded-full hover:bg-white/80">
                    <IconX className="size-3.5" aria-hidden="true" />
                  </button>
                </li>
              );
            })}
          </ul>
        ) : (
          <p className={cn("text-[0.875rem]", showErrors ? "font-medium text-coral-600" : "text-ink-500")}>{showErrors ? issueCopy.keywords_required : "No keywords yet."}</p>
        )}
        {showErrors && listErrors.filter((e) => e.code !== "keywords_required").map((e, n) => (
          <p key={n} className="text-[0.825rem] font-medium text-coral-600">{keywords[e.index ?? -1] ? `“${keywords[e.index!]}”: ` : ""}{issueCopy[e.code]}</p>
        ))}
        {redundant.length ? (
          <p className="text-[0.8125rem] text-ink-700">
            <span className="font-semibold">Tip:</span> {redundant.map((r) => `“${r.keyword}” is already covered by “${r.coveredBy}”`).join("; ")}. You can remove {redundant.length === 1 ? "it" : "them"} — it won’t change who gets a reply.
          </p>
        ) : null}
        <p className="sr-only" role="status" aria-live="polite">{notice}</p>
      </div>

      <details className="group rounded-2xl border border-line bg-mist p-4 open:bg-white">
        <summary className="cursor-pointer list-none text-[0.875rem] font-semibold text-ink-950 marker:hidden [&::-webkit-details-marker]:hidden">
          <span className="mr-1.5 inline-block text-violet-700 transition-transform group-open:rotate-90" aria-hidden="true">›</span>
          How matching works · try a comment
        </summary>
        <div className="mt-3 grid gap-3 text-[0.85rem] text-ink-700">
          <ul className="grid list-disc gap-1 pl-5">
            <li>Upper and lower case don’t matter, and extra spaces are ignored.</li>
            <li>Keywords match as whole words or phrases: <span className="font-semibold text-ink-950">“guide”</span> matches “Guide please!” but not “guided”.</li>
            <li>Phrases must appear in the same order: “price list” doesn’t match “list price”.</li>
            <li>Spelling must match — there’s no fuzzy or AI guessing. Add common variants as extra keywords.</li>
          </ul>
          <label htmlFor={`${uid}-try`} className="font-semibold text-ink-950">Test a comment</label>
          <input id={`${uid}-try`} value={sample} onChange={(e) => setSample(e.target.value)} placeholder="Type a comment to test" className={control} autoComplete="off" />
          {sample.trim() ? (
            <p role="status" className={cn("flex items-start gap-1.5 font-semibold", matched ? "text-mint-700" : "text-ink-700")}>
              {matched ? <IconCheck className="mt-0.5 size-4 shrink-0" strokeWidth={2.4} aria-hidden="true" /> : null}
              <span className="[overflow-wrap:anywhere]">{matched ? `Matches “${matched}” — this comment would get the private reply.` : keywords.length ? "No keyword matches — this comment wouldn’t get a reply." : "Add a keyword first."}</span>
            </p>
          ) : null}
          <p className="text-[0.8rem] text-ink-500">This checks the matching rule only. Nothing is sent.</p>
        </div>
      </details>
    </div>
  );
}
