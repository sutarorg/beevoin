import type { ReactNode } from "react";
import { cn } from "@/lib/cn";

export function Eyebrow({
  children,
  tone = "light",
  className,
}: {
  children: ReactNode;
  tone?: "light" | "dark";
  className?: string;
}) {
  return (
    <span
      className={cn(
        "t-eyebrow inline-flex items-center gap-2 rounded-full px-3 py-1.5",
        tone === "light"
          ? "bg-white text-violet-700 ring-1 ring-lavender-200 shadow-[0_1px_2px_rgb(14_11_43/0.04)]"
          : "bg-white/10 text-white ring-1 ring-white/20",
        className,
      )}
    >
      <span aria-hidden="true" className="size-1.5 rounded-full bg-honey-400 shadow-[0_0_0_3px_rgb(255_201_74/0.25)]" />
      {children}
    </span>
  );
}
