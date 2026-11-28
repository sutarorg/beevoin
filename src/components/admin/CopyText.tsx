"use client";

import { useState } from "react";
import { cn } from "@/lib/cn";

/** Monospace identifier with a copy button (for correlation IDs and record IDs). */
export function CopyText({ value, className, label }: { value: string; className?: string; label?: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <span className={cn("relative inline-flex min-w-0 max-w-full items-center gap-1.5", className)}>
      <code className="min-w-0 truncate rounded-md bg-[#f3f2f8] px-1.5 py-0.5 font-mono text-[0.78rem] text-ink-800" title={value}>{value}</code>
      <button
        type="button"
        onClick={() => {
          navigator.clipboard?.writeText(value).then(() => {
            setCopied(true);
            setTimeout(() => setCopied(false), 1500);
          }, () => {});
        }}
        className="shrink-0 rounded-md px-1.5 py-0.5 text-[0.72rem] font-semibold text-violet-700 hover:bg-lavender-50"
        aria-label={`Copy ${label ?? "value"} ${value}`}
      >
        {copied ? "Copied" : "Copy"}
      </button>
      <span role="status" className="sr-only">{copied ? "Copied to clipboard" : ""}</span>
    </span>
  );
}
