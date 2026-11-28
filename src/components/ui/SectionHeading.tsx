import type { ReactNode } from "react";
import { cn } from "@/lib/cn";
import { Eyebrow } from "./Eyebrow";

export function SectionHeading({
  eyebrow,
  title,
  description,
  align = "center",
  tone = "light",
  as: Tag = "h2",
  className,
  id,
}: {
  eyebrow?: string;
  title: ReactNode;
  description?: ReactNode;
  align?: "center" | "left";
  tone?: "light" | "dark";
  as?: "h1" | "h2";
  className?: string;
  id?: string;
}) {
  return (
    <div
      className={cn(
        "flex flex-col gap-4",
        align === "center" ? "items-center text-center mx-auto max-w-[680px]" : "items-start max-w-[620px]",
        className,
      )}
    >
      {eyebrow ? <Eyebrow tone={tone}>{eyebrow}</Eyebrow> : null}
      <Tag id={id} className={cn(Tag === "h1" ? "t-h1" : "t-h2", tone === "dark" ? "text-white" : "text-ink-950", "text-balance")}>
        {title}
      </Tag>
      {description ? (
        <p className={cn("t-lead text-pretty", tone === "dark" ? "text-white/80" : "text-ink-700")}>{description}</p>
      ) : null}
    </div>
  );
}
