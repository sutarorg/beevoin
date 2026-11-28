import type { ReactNode } from "react";
import { cn } from "@/lib/cn";

export function Container({
  children,
  className,
  size = "default",
}: {
  children: ReactNode;
  className?: string;
  size?: "default" | "narrow" | "wide";
}) {
  return (
    <div
      className={cn(
        "mx-auto w-full px-5 sm:px-8 xl:px-10",
        size === "default" && "max-w-[1280px]",
        size === "narrow" && "max-w-[800px]",
        size === "wide" && "max-w-[1400px]",
        className,
      )}
    >
      {children}
    </div>
  );
}
