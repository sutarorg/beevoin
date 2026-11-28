"use client";

import { STEPS, stepIndex, type StepId } from "@/lib/automation/validate";
import { IconCheck } from "@/components/ui/Icons";
import { cn } from "@/lib/cn";

export interface StepView {
  id: StepId;
  state: "complete" | "current" | "upcoming" | "skipped" | "blocked";
  reachable: boolean;
}

/**
 * Compact progress: “Step X of 7” with a bar on small screens; a clickable list of the seven steps from `md`.
 * Steps the user can’t reach yet are disabled. State is never shown by colour alone (icons + text).
 */
export function StepProgress({ steps, current, onGo, disabled }: { steps: StepView[]; current: StepId; onGo: (s: StepId) => void; disabled?: boolean }) {
  const idx = stepIndex(current);
  const meta = STEPS[idx];
  return (
    <nav aria-label="Automation steps" className="min-w-0">
      {/* Small screens */}
      <div className="md:hidden">
        <div className="flex items-baseline justify-between gap-3">
          <p className="text-[0.8rem] font-semibold text-ink-500">Step {idx + 1} of {STEPS.length}</p>
          <p className="truncate text-[0.875rem] font-semibold text-ink-950">{meta.label}</p>
        </div>
        <div className="mt-2 flex gap-1" aria-hidden="true">
          {steps.map((s, i) => (
            <span key={s.id} className={cn("h-1.5 flex-1 rounded-full", i < idx ? (s.state === "skipped" ? "bg-lavender-200" : "bg-violet-600") : i === idx ? "bg-violet-700" : "bg-lavender-100")} />
          ))}
        </div>
      </div>
      {/* md and up */}
      <ol className="hidden grid-cols-7 gap-1 md:grid">
        {steps.map((s, i) => {
          const m = STEPS[i];
          const isCurrent = s.id === current;
          const can = s.reachable && !isCurrent && !disabled;
          return (
            <li key={s.id} className="min-w-0">
              <button
                type="button"
                onClick={() => can && onGo(s.id)}
                disabled={!can && !isCurrent}
                aria-current={isCurrent ? "step" : undefined}
                aria-label={`Step ${i + 1}: ${m.label}${s.state === "complete" ? " (complete)" : s.state === "skipped" ? " (not needed)" : s.state === "blocked" ? " (needs attention)" : ""}`}
                className={cn(
                  "group flex w-full flex-col items-center gap-1.5 rounded-xl px-1 py-2 text-center transition-colors",
                  can ? "hover:bg-lavender-50" : "",
                  !s.reachable && !isCurrent ? "cursor-not-allowed" : "",
                )}
              >
                <span className="relative flex w-full items-center justify-center" aria-hidden="true">
                  {i > 0 ? <span className={cn("absolute right-1/2 top-1/2 mr-4 h-px w-[calc(100%-2rem)] -translate-y-1/2", i <= idx ? "bg-violet-400" : "bg-line-strong")} /> : null}
                  <span
                    className={cn(
                      "relative grid size-8 place-items-center rounded-full text-[0.8rem] font-bold",
                      isCurrent && "bg-violet-700 text-white ring-4 ring-violet-600/15",
                      !isCurrent && s.state === "complete" && "bg-lavender-100 text-violet-800 ring-1 ring-violet-400",
                      !isCurrent && s.state === "blocked" && "bg-white text-coral-600 ring-1 ring-coral-600/50",
                      !isCurrent && s.state === "skipped" && "border border-dashed border-line-strong bg-white text-ink-500",
                      !isCurrent && s.state === "upcoming" && "bg-white text-ink-500 ring-1 ring-line-strong",
                    )}
                  >
                    {!isCurrent && s.state === "complete" ? <IconCheck className="size-4" strokeWidth={2.4} /> : !isCurrent && s.state === "skipped" ? "–" : i + 1}
                  </span>
                </span>
                <span className={cn("block w-full truncate text-[0.75rem] leading-tight", isCurrent ? "font-bold text-ink-950" : s.reachable ? "font-semibold text-ink-700" : "font-medium text-ink-500")}>
                  {m.label}
                </span>
              </button>
            </li>
          );
        })}
      </ol>
    </nav>
  );
}
