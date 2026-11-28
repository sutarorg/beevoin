"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useCallback, useEffect, useId, useRef, useState } from "react";
import { Logo } from "@/components/brand/Logo";
import { IconBook, IconChevronDown, IconClose, IconMenu, IconSettings, IconLock, IconShield } from "@/components/ui/Icons";
import { crumbs, type ShellVariant } from "@/lib/dashboard/nav";
import { adminCrumbs } from "@/lib/admin/nav";
import { logout } from "@/app/actions/auth";
import { cn } from "@/lib/cn";
import { NavLinks } from "./NavLinks";
import type { Tone } from "./ui";

export interface ShellContext {
  name: string | null;
  email: string | null;
  plan: { label: string; tone: Tone } | null;
  accounts: { connected: number; needsAttention: number } | null;
  /** Admin shell only: the backend-confirmed admin identity. */
  admin?: { mfa: boolean };
}

export function Topbar({ ctx, variant = "dashboard" }: { ctx: ShellContext; variant?: ShellVariant }) {
  const pathname = usePathname();
  const isAdmin = variant === "admin";
  const trail = isAdmin ? adminCrumbs(pathname) : crumbs(pathname);
  const home = isAdmin ? "/admin" : "/dashboard";
  const [drawer, setDrawer] = useState(false);
  const closeDrawer = useCallback(() => setDrawer(false), []);

  return (
    <>
      <header className="sticky top-0 z-30 border-b border-line bg-white/90 supports-[backdrop-filter]:bg-white/75 supports-[backdrop-filter]:backdrop-blur-xl">
        <div className="mx-auto flex h-16 w-full max-w-[1320px] items-center gap-3 px-4 sm:px-6 lg:px-8">
          <button
            type="button"
            onClick={() => setDrawer(true)}
            aria-label="Open navigation"
            aria-expanded={drawer}
            aria-controls="dash-drawer"
            className="-ml-1.5 grid size-11 place-items-center rounded-xl text-ink-950 hover:bg-lavender-50 lg:hidden"
          >
            <IconMenu className="size-5" />
          </button>
          <div className="flex items-center gap-2 lg:hidden">
            <Logo height={22} href={home} />
            {isAdmin ? <span className="rounded-full bg-honey-400 px-2 py-0.5 text-[0.68rem] font-bold uppercase tracking-[0.06em] text-ink-950">Admin</span> : null}
          </div>

          <nav aria-label="Breadcrumb" className="hidden min-w-0 lg:block">
            <ol className="flex min-w-0 items-center gap-1.5 text-[0.875rem]">
              {trail.map((c, i) => (
                <li key={i} className="flex min-w-0 items-center gap-1.5">
                  {i > 0 ? <span aria-hidden="true" className="text-ink-300">/</span> : null}
                  {c.href ? (
                    <Link href={c.href} className="truncate font-medium text-ink-500 hover:text-violet-700">{c.label}</Link>
                  ) : (
                    <span aria-current="page" className="truncate font-semibold text-ink-950">{c.label}</span>
                  )}
                </li>
              ))}
            </ol>
          </nav>

          <div className="ml-auto flex items-center gap-1.5 sm:gap-2">
            {isAdmin ? (
              <span className="hidden h-8 items-center gap-2 rounded-full bg-lavender-50 px-3 text-[0.8rem] font-semibold text-violet-800 ring-1 ring-inset ring-lavender-200 md:inline-flex">
                <IconLock className="size-3.5" aria-hidden="true" />
                Admin session{ctx.admin?.mfa ? " · MFA" : ""}
              </span>
            ) : (
              <>
                <AccountContext ctx={ctx} />
                <Link href="/help" aria-label="Help centre" title="Help centre" className="grid size-10 place-items-center rounded-xl text-ink-700 hover:bg-lavender-50 hover:text-violet-700">
                  <IconBook className="size-[19px]" aria-hidden="true" />
                </Link>
              </>
            )}
            <ProfileMenu ctx={ctx} admin={isAdmin} />
          </div>
        </div>
      </header>
      <MobileDrawer open={drawer} onClose={closeDrawer} ctx={ctx} variant={variant} />
    </>
  );
}

function AccountContext({ ctx }: { ctx: ShellContext }) {
  const a = ctx.accounts;
  return (
    <div className="hidden items-center gap-2 md:flex">
      {a ? (
        <Link
          href="/dashboard/instagram"
          className={cn(
            "inline-flex h-8 items-center gap-2 rounded-full px-3 text-[0.8rem] font-semibold ring-1 ring-inset transition-colors",
            a.needsAttention ? "bg-coral-50 text-coral-600 ring-coral-600/25 hover:bg-coral-50/70" : a.connected ? "bg-mint-50 text-mint-700 ring-mint-500/30" : "bg-[#f3f2f8] text-ink-700 ring-line-strong",
          )}
        >
          <span aria-hidden="true" className={cn("size-1.5 rounded-full", a.needsAttention ? "bg-coral-600" : a.connected ? "bg-mint-500" : "bg-ink-300")} />
          {a.needsAttention ? `${a.needsAttention} account${a.needsAttention > 1 ? "s" : ""} need${a.needsAttention > 1 ? "" : "s"} attention` : a.connected ? `${a.connected} Instagram connected` : "No Instagram connected"}
        </Link>
      ) : null}
      {ctx.plan ? (
        <Link href="/dashboard/billing" className="inline-flex h-8 items-center rounded-full bg-lavender-50 px-3 text-[0.8rem] font-semibold text-violet-800 ring-1 ring-inset ring-lavender-200 hover:bg-lavender-100">
          {ctx.plan.label}
        </Link>
      ) : null}
    </div>
  );
}

function initials(name: string | null, email: string | null) {
  const src = name?.trim() || email || "?";
  const parts = src.split(/[\s@._-]+/).filter(Boolean);
  return ((parts[0]?.[0] ?? "?") + (name && parts[1] ? parts[1][0] : "")).toUpperCase();
}

function ProfileMenu({ ctx, admin = false }: { ctx: ShellContext; admin?: boolean }) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const btn = useRef<HTMLButtonElement>(null);
  const id = useId();
  const pathname = usePathname();
  const [lastPath, setLastPath] = useState(pathname);
  if (pathname !== lastPath) {
    setLastPath(pathname);
    setOpen(false);
  }

  useEffect(() => {
    if (!open) return;
    const onDown = (e: PointerEvent) => {
      if (!ref.current?.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setOpen(false);
        btn.current?.focus();
      }
    };
    document.addEventListener("pointerdown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("pointerdown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  const item = "flex min-h-10 items-center gap-2.5 rounded-lg px-2.5 text-[0.875rem] font-medium text-ink-800 hover:bg-lavender-50 hover:text-violet-800";
  return (
    <div ref={ref} className="relative">
      <button
        ref={btn}
        type="button"
        aria-expanded={open}
        aria-controls={id}
        aria-label="Account menu"
        onClick={() => setOpen((o) => !o)}
        className="flex h-10 items-center gap-1.5 rounded-full py-1 pl-1 pr-2 hover:bg-lavender-50"
      >
        <span aria-hidden="true" className="grid size-8 place-items-center rounded-full bg-[linear-gradient(135deg,#6d4aff,#a82bc4)] text-[0.75rem] font-bold text-white">{initials(ctx.name, ctx.email)}</span>
        <IconChevronDown className={cn("size-3.5 text-ink-500 transition-transform", open && "rotate-180")} aria-hidden="true" />
      </button>
      <div id={id} hidden={!open} className="absolute right-0 top-[calc(100%+8px)] z-40 w-[260px] rounded-2xl border border-line bg-white p-2 shadow-float">
        <div className="border-b border-line px-2.5 pb-2.5 pt-1.5">
          <p className="truncate text-[0.9rem] font-semibold text-ink-950">{ctx.name ?? (admin ? "Administrator" : "Your account")}</p>
          {ctx.email ? <p className="truncate text-[0.8rem] text-ink-500">{ctx.email}</p> : null}
          {admin ? (
            <p className="mt-1.5 text-[0.75rem] font-semibold text-violet-800">
              Role: Admin{ctx.admin ? ` · ${ctx.admin.mfa ? "MFA verified" : "MFA not used this session"}` : ""}
            </p>
          ) : null}
        </div>
        {admin ? (
          <ul className="grid gap-0.5 py-1.5">
            <li><Link href="/admin/audit-logs" className={item}><IconShield className="size-4 text-ink-500" aria-hidden="true" />Audit logs</Link></li>
          </ul>
        ) : (
          <ul className="grid gap-0.5 py-1.5">
            <li><Link href="/dashboard/settings/profile" className={item}><IconSettings className="size-4 text-ink-500" aria-hidden="true" />Profile</Link></li>
            <li><Link href="/dashboard/settings/security" className={item}><IconLock className="size-4 text-ink-500" aria-hidden="true" />Security</Link></li>
            <li><Link href="/help" className={item}><IconBook className="size-4 text-ink-500" aria-hidden="true" />Help centre</Link></li>
          </ul>
        )}
        <form action={logout} className="border-t border-line pt-1.5">
          <button type="submit" className={cn(item, "w-full text-coral-600 hover:bg-coral-50 hover:text-coral-600")}>Log out</button>
        </form>
      </div>
    </div>
  );
}

/** Mobile/tablet navigation: a native modal <dialog> (top layer — unaffected by the blurred header), with focus containment, Esc and scroll lock. */
function MobileDrawer({ open, onClose, ctx, variant }: { open: boolean; onClose: () => void; ctx: ShellContext; variant: ShellVariant }) {
  const isAdmin = variant === "admin";
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (open && !d.open) d.showModal();
    if (!open && d.open) d.close();
  }, [open]);
  useEffect(() => {
    const mq = window.matchMedia("(min-width: 1024px)");
    const onChange = () => mq.matches && onClose();
    mq.addEventListener("change", onChange);
    return () => mq.removeEventListener("change", onChange);
  }, [onClose]);

  return (
    <dialog
      ref={ref}
      id="dash-drawer"
      aria-label={isAdmin ? "Admin navigation" : "Dashboard navigation"}
      onClose={onClose}
      onClick={(e) => e.target === ref.current && onClose()}
      className="fixed inset-y-0 left-0 m-0 h-dvh max-h-none w-[min(320px,86vw)] max-w-none bg-night-950 p-0 text-white backdrop:bg-night-950/50 open:animate-[drawer-in_200ms_ease-out] motion-reduce:open:animate-none"
    >
      <div className="relative flex h-full flex-col px-4 pb-6 pt-4">
        <div aria-hidden="true" className="pointer-events-none absolute inset-0 bg-[radial-gradient(120%_50%_at_0%_0%,rgba(109,74,255,0.25),transparent_60%)]" />
        <div className="relative flex h-12 items-center justify-between pl-2">
          <span className="flex items-center gap-2">
            <Logo tone="light" height={24} href={isAdmin ? "/admin" : "/dashboard"} />
            {isAdmin ? <span className="rounded-full bg-honey-400 px-2 py-0.5 text-[0.68rem] font-bold uppercase tracking-[0.06em] text-ink-950">Admin</span> : null}
          </span>
          <button type="button" onClick={onClose} aria-label="Close navigation" className="grid size-11 place-items-center rounded-xl text-night-200 hover:bg-white/10 hover:text-white">
            <IconClose className="size-5" />
          </button>
        </div>
        <nav aria-label={isAdmin ? "Admin" : "Dashboard"} className="relative mt-6">
          <NavLinks onNavigate={onClose} variant={variant} />
        </nav>
        <div className="relative mt-auto grid gap-2 border-t border-white/10 pt-4 text-[0.85rem]">
          {isAdmin ? <p className="text-night-300">Signed in as <span className="font-semibold text-white [overflow-wrap:anywhere]">{ctx.email ?? ctx.name ?? "admin"}</span></p> : null}
          {ctx.plan ? <p className="text-night-300">Plan: <span className="font-semibold text-white">{ctx.plan.label}</span></p> : null}
          {ctx.accounts ? (
            <p className="text-night-300">
              Instagram: <span className="font-semibold text-white">{ctx.accounts.connected} connected</span>
              {ctx.accounts.needsAttention ? <span className="text-[#ff9fb2]">{` · ${ctx.accounts.needsAttention} ${ctx.accounts.needsAttention === 1 ? "needs" : "need"} attention`}</span> : null}
            </p>
          ) : null}
        </div>
      </div>
    </dialog>
  );
}
