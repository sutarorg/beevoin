"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { dashboardNav, isActive, type ShellVariant } from "@/lib/dashboard/nav";
import { adminNav } from "@/lib/admin/nav";
import { cn } from "@/lib/cn";
import { NavIcon } from "./NavIcon";

export function NavLinks({ onNavigate, variant = "dashboard" }: { onNavigate?: () => void; variant?: ShellVariant }) {
  const pathname = usePathname();
  const items = variant === "admin" ? adminNav : dashboardNav;
  return (
    <ul className="grid gap-1">
      {items.map((item) => {
        const active = isActive(pathname, item.href);
        return (
          <li key={item.href}>
            <Link
              href={item.href}
              onClick={onNavigate}
              aria-current={active ? "page" : undefined}
              className={cn(
                "group relative flex min-h-11 items-center gap-3 rounded-xl px-3 text-[0.925rem] font-medium outline-none transition-colors focus-visible:ring-2 focus-visible:ring-violet-400",
                active ? "bg-white/[0.09] text-white" : "text-night-200 hover:bg-white/[0.05] hover:text-white",
              )}
            >
              <span aria-hidden="true" className={cn("absolute inset-y-2 left-0 w-[3px] rounded-full transition-opacity", active ? "bg-[linear-gradient(180deg,#9a82ff,#c23bd4)] opacity-100" : "opacity-0")} />
              <span aria-hidden="true" className={cn("grid size-8 place-items-center rounded-lg transition-colors", active ? "bg-violet-600 text-white shadow-[0_6px_16px_-6px_rgba(109,74,255,0.9)]" : "bg-white/[0.06] text-night-300 group-hover:text-white")}>
                <NavIcon icon={item.icon} className="size-[17px]" />
              </span>
              <span className="min-w-0">{item.label}</span>
            </Link>
          </li>
        );
      })}
    </ul>
  );
}
