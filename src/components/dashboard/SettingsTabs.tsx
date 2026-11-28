"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { cn } from "@/lib/cn";

const tabs = [
  { href: "/dashboard/settings", label: "General" },
  { href: "/dashboard/settings/profile", label: "Profile" },
  { href: "/dashboard/settings/security", label: "Security" },
  { href: "/dashboard/settings/feedback", label: "Feedback" },
];

export function SettingsTabs() {
  const pathname = usePathname();
  return (
    <nav aria-label="Settings sections" className="-mx-1 overflow-x-auto px-1">
      <ul className="flex w-max gap-1 rounded-full bg-white p-1 ring-1 ring-inset ring-line">
        {tabs.map((t) => {
          const active = pathname === t.href;
          return (
            <li key={t.href}>
              <Link href={t.href} aria-current={active ? "page" : undefined} className={cn("inline-flex h-9 items-center rounded-full px-4 text-[0.875rem] font-semibold transition-colors", active ? "bg-ink-950 text-white" : "text-ink-700 hover:text-violet-800")}>
                {t.label}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
