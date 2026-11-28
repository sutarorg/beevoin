import type { ReactNode } from "react";
import { Container } from "@/components/ui/Container";
import { Eyebrow } from "@/components/ui/Eyebrow";
import { cn } from "@/lib/cn";

export function PageHero({
  eyebrow,
  title,
  description,
  children,
  align = "center",
  aside,
  compact,
}: {
  eyebrow?: string;
  title: ReactNode;
  description?: ReactNode;
  children?: ReactNode;
  align?: "center" | "left";
  aside?: ReactNode;
  compact?: boolean;
}) {
  return (
    <section className="relative -mt-16 overflow-hidden pt-16">
      <div aria-hidden="true" className="pointer-events-none absolute inset-0 -z-10">
        <div className="absolute inset-0 bg-[radial-gradient(70%_80%_at_50%_0%,#f1ecff_0%,rgba(246,243,255,0.55)_45%,rgba(255,255,255,0)_80%)]" />
        <div className="absolute inset-0 bg-[radial-gradient(rgba(109,74,255,0.11)_1px,transparent_1.2px)] [background-size:22px_22px] [mask-image:radial-gradient(60%_70%_at_50%_10%,black,transparent_75%)]" />
      </div>
      <Container className={cn(compact ? "pb-10 pt-12 sm:pt-16" : "pb-14 pt-14 sm:pb-16 sm:pt-20")}>
        <div
          className={cn(
            aside ? "grid items-center gap-10 lg:grid-cols-[minmax(0,1.1fr)_minmax(0,0.9fr)]" : "",
          )}
        >
          <div
            className={cn(
              "flex flex-col gap-5",
              align === "center" && !aside ? "mx-auto max-w-[760px] items-center text-center" : "max-w-[680px] items-start",
            )}
          >
            {eyebrow ? <Eyebrow>{eyebrow}</Eyebrow> : null}
            <h1 className="t-h1 text-balance text-ink-950">{title}</h1>
            {description ? <p className="t-lead max-w-[620px] text-pretty text-ink-700">{description}</p> : null}
            {children}
          </div>
          {aside ? <div className="relative">{aside}</div> : null}
        </div>
      </Container>
    </section>
  );
}
