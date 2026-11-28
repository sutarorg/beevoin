import type { ReactNode } from "react";
import { IconInfo } from "@/components/ui/Icons";
import { cn } from "@/lib/cn";

const tones = {
  info: "border-lavender-200 bg-lavender-50 text-ink-800",
  warning: "border-honey-400/60 bg-[#fff8e6] text-[#6b4a00]",
  pending: "border-honey-400/60 bg-[#fff8e6] text-[#6b4a00]",
} as const;

export function AuthNotice({ tone, title, children, className }: { tone: keyof typeof tones; title?: string; children: ReactNode; className?: string }) {
  return (
    <div role={tone === "info" ? "status" : "alert"} className={cn("flex items-start gap-3 rounded-2xl border p-4 text-[0.9rem] leading-relaxed", tones[tone], className)}>
      <IconInfo className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
      <div>
        {title ? <p className="font-semibold">{title}</p> : null}
        <p className={title ? "mt-0.5" : undefined}>{children}</p>
      </div>
    </div>
  );
}
