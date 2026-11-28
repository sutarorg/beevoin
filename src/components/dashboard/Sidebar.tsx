import { Logo } from "@/components/brand/Logo";
import type { ShellVariant } from "@/lib/dashboard/nav";
import { NavLinks } from "./NavLinks";

/** Stable dark-navy sidebar (≥1024px). Customer dashboard: the five main destinations only. Admin: the eight admin destinations. */
export function Sidebar({ variant = "dashboard" }: { variant?: ShellVariant }) {
  const admin = variant === "admin";
  return (
    <aside className="sticky top-0 hidden h-dvh flex-col overflow-y-auto bg-night-950 px-4 pb-6 pt-5 lg:flex">
      <div aria-hidden="true" className="pointer-events-none absolute inset-0 bg-[radial-gradient(120%_50%_at_0%_0%,rgba(109,74,255,0.22),transparent_60%),radial-gradient(90%_40%_at_100%_100%,rgba(194,59,212,0.12),transparent_60%)]" />
      <div className="relative flex h-10 items-center px-2">
        <Logo tone="light" height={26} href={admin ? "/admin" : "/dashboard"} />
        {admin ? <span className="ml-2.5 rounded-full bg-honey-400 px-2 py-0.5 text-[0.7rem] font-bold uppercase tracking-[0.06em] text-ink-950">Admin</span> : null}
      </div>
      <nav aria-label={admin ? "Admin" : "Dashboard"} className="relative mt-8">
        <NavLinks variant={variant} />
      </nav>
    </aside>
  );
}
