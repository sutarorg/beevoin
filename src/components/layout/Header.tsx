"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useCallback, useEffect, useId, useRef, useState } from "react";
import { Logo } from "@/components/brand/Logo";
import { ButtonLink } from "@/components/ui/Button";
import { IconChevronDown, IconClose, IconMenu, IconBook, IconSparkle, IconInfo } from "@/components/ui/Icons";
import { primaryNav, resourcesNav } from "@/lib/site";
import { cn } from "@/lib/cn";

const resourceIcons = [IconBook, IconSparkle, IconInfo];

function isActive(pathname: string, href: string) {
  return pathname === href || pathname.startsWith(href + "/");
}

export function Header() {
  const pathname = usePathname() ?? "/";
  const [scrolled, setScrolled] = useState(false);
  const [resOpen, setResOpen] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const resId = useId();
  const mobileId = useId();
  const resWrap = useRef<HTMLLIElement>(null);
  const resBtn = useRef<HTMLButtonElement>(null);
  const menuBtn = useRef<HTMLButtonElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 8);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  // Close menus after navigation
  const [lastPath, setLastPath] = useState(pathname);
  if (pathname !== lastPath) {
    setLastPath(pathname);
    setResOpen(false);
    setMobileOpen(false);
  }

  // Resources dropdown: click outside + Escape
  useEffect(() => {
    if (!resOpen) return;
    const onDown = (e: MouseEvent) => {
      if (resWrap.current && !resWrap.current.contains(e.target as Node)) setResOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setResOpen(false);
        resBtn.current?.focus();
      }
    };
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [resOpen]);

  const closeMobile = useCallback((returnFocus = true) => {
    setMobileOpen(false);
    if (returnFocus) requestAnimationFrame(() => menuBtn.current?.focus());
  }, []);

  // Mobile menu: scroll lock, Escape, focus trap, close on desktop resize
  useEffect(() => {
    if (!mobileOpen) return;
    const prev = document.documentElement.style.overflow;
    document.documentElement.style.overflow = "hidden";
    const panel = panelRef.current;
    const focusables = () =>
      Array.from(panel?.querySelectorAll<HTMLElement>('a[href],button:not([disabled])') ?? []);
    requestAnimationFrame(() => focusables()[0]?.focus());
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        closeMobile();
      } else if (e.key === "Tab") {
        const f = focusables();
        if (!f.length) return;
        const first = f[0];
        const last = f[f.length - 1];
        if (e.shiftKey && document.activeElement === first) {
          e.preventDefault();
          last.focus();
        } else if (!e.shiftKey && document.activeElement === last) {
          e.preventDefault();
          first.focus();
        }
      }
    };
    const mq = window.matchMedia("(min-width: 1024px)");
    const onMq = () => mq.matches && closeMobile(false);
    document.addEventListener("keydown", onKey);
    mq.addEventListener("change", onMq);
    return () => {
      document.documentElement.style.overflow = prev;
      document.removeEventListener("keydown", onKey);
      mq.removeEventListener("change", onMq);
    };
  }, [mobileOpen, closeMobile]);

  const resourcesActive = resourcesNav.some((l) => isActive(pathname, l.href));

  return (
    <header className="sticky top-0 z-50">
      {/* Backdrop lives on its own layer: a filter on <header> would become the containing block for the fixed mobile panel. */}
      <div
        aria-hidden="true"
        className={cn(
          "pointer-events-none absolute inset-x-0 top-0 h-16 border-b transition-[background-color,box-shadow,border-color] duration-200",
          mobileOpen
            ? "border-line/80 bg-white"
            : scrolled
              ? "border-line/80 bg-white/88 shadow-[0_6px_24px_-18px_rgb(48_30_140/0.35)] backdrop-blur-xl"
              : "border-transparent bg-transparent",
        )}
      />
      <div className="relative mx-auto flex h-16 w-full max-w-[1280px] items-center gap-6 px-5 sm:px-8 xl:px-10">
        <Logo height={27} className="shrink-0" />

        <nav aria-label="Main" className="ml-6 hidden lg:block">
          <ul className="flex items-center gap-1">
            {primaryNav.map((item) => (
              <li key={item.href}>
                <NavItem href={item.href} active={isActive(pathname, item.href)}>
                  {item.label}
                </NavItem>
              </li>
            ))}
            <li className="relative" ref={resWrap}>
              <button
                ref={resBtn}
                type="button"
                aria-expanded={resOpen}
                aria-controls={resId}
                onClick={() => setResOpen((v) => !v)}
                className={cn(
                  "inline-flex h-10 items-center gap-1 rounded-full px-3.5 text-[0.9rem] font-medium transition-colors",
                  resourcesActive || resOpen ? "text-ink-950" : "text-ink-700 hover:text-ink-950",
                  "hover:bg-lavender-50",
                )}
              >
                Resources
                <IconChevronDown className={cn("size-4 transition-transform duration-200", resOpen && "rotate-180")} />
              </button>
              <div
                id={resId}
                hidden={!resOpen}
                className="absolute left-1/2 top-[calc(100%+10px)] w-[360px] -translate-x-1/2 rounded-[20px] border border-line bg-white p-2 shadow-float"
              >
                <ul>
                  {resourcesNav.map((item, i) => {
                    const Icon = resourceIcons[i] ?? IconBook;
                    return (
                      <li key={item.href}>
                        <Link
                          href={item.href}
                          aria-current={isActive(pathname, item.href) ? "page" : undefined}
                          onClick={() => setResOpen(false)}
                          className="flex gap-3 rounded-[14px] p-3 transition-colors hover:bg-lavender-50 focus-visible:bg-lavender-50"
                        >
                          <span className="mt-0.5 grid size-9 shrink-0 place-items-center rounded-xl bg-lavender-100 text-violet-700">
                            <Icon className="size-[18px]" />
                          </span>
                          <span>
                            <span className="block text-[0.925rem] font-semibold text-ink-950">{item.label}</span>
                            <span className="mt-0.5 block text-[0.8125rem] leading-snug text-ink-500">{item.description}</span>
                          </span>
                        </Link>
                      </li>
                    );
                  })}
                </ul>
              </div>
            </li>
            <li>
              <NavItem href="/faq" active={isActive(pathname, "/faq")}>
                FAQ
              </NavItem>
            </li>
          </ul>
        </nav>

        <div className="ml-auto hidden items-center gap-2 lg:flex">
          <Link
            href="/login"
            className="inline-flex h-10 items-center rounded-full px-4 text-[0.9rem] font-medium text-ink-800 transition-colors hover:bg-lavender-50 hover:text-ink-950"
          >
            Login
          </Link>
          <ButtonLink href="/signup" size="sm" className="px-5">
            Get Started
          </ButtonLink>
        </div>

        <button
          ref={menuBtn}
          type="button"
          className="ml-auto grid size-11 place-items-center rounded-full text-ink-950 transition-colors hover:bg-lavender-50 lg:hidden"
          aria-expanded={mobileOpen}
          aria-controls={mobileId}
          aria-label={mobileOpen ? "Close menu" : "Open menu"}
          onClick={() => (mobileOpen ? closeMobile() : setMobileOpen(true))}
        >
          {mobileOpen ? <IconClose className="size-6" /> : <IconMenu className="size-6" />}
        </button>
      </div>

      {/* Mobile menu */}
      <div
        id={mobileId}
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-label="Menu"
        hidden={!mobileOpen}
        className="fixed inset-x-0 bottom-0 top-16 z-40 overflow-y-auto overscroll-contain border-t border-line bg-white lg:hidden"
      >
        <nav aria-label="Mobile" className="mx-auto flex min-h-full max-w-[640px] flex-col px-5 pb-8 pt-4 sm:px-8">
          <ul className="divide-y divide-line">
            {[...primaryNav, { label: "FAQ", href: "/faq" }].map((item) => (
              <li key={item.href}>
                <Link
                  href={item.href}
                  onClick={() => closeMobile(false)}
                  aria-current={isActive(pathname, item.href) ? "page" : undefined}
                  className="flex items-center justify-between py-4 font-display text-[1.2rem] font-bold tracking-[-0.02em] text-ink-950 aria-[current=page]:text-violet-700"
                >
                  {item.label}
                </Link>
              </li>
            ))}
          </ul>
          <p className="t-eyebrow mt-7 text-ink-500">Resources</p>
          <ul className="mt-2 grid gap-1">
            {resourcesNav.map((item) => (
              <li key={item.href}>
                <Link
                  href={item.href}
                  onClick={() => closeMobile(false)}
                  aria-current={isActive(pathname, item.href) ? "page" : undefined}
                  className="block rounded-xl px-3 py-3 -mx-3 hover:bg-lavender-50"
                >
                  <span className="block font-semibold text-ink-950">{item.label}</span>
                  <span className="block text-sm text-ink-500">{item.description}</span>
                </Link>
              </li>
            ))}
          </ul>
          <div className="mt-auto grid gap-3 pt-8">
            <ButtonLink href="/signup" size="lg" onClick={() => closeMobile(false)}>
              Get Started
            </ButtonLink>
            <ButtonLink href="/login" variant="secondary" size="lg" onClick={() => closeMobile(false)}>
              Login
            </ButtonLink>
          </div>
        </nav>
      </div>
    </header>
  );
}

function NavItem({ href, active, children }: { href: string; active: boolean; children: React.ReactNode }) {
  return (
    <Link
      href={href}
      aria-current={active ? "page" : undefined}
      className={cn(
        "relative inline-flex h-10 items-center rounded-full px-3.5 text-[0.9rem] font-medium transition-colors hover:bg-lavender-50",
        active ? "text-ink-950" : "text-ink-700 hover:text-ink-950",
      )}
    >
      {children}
      {active ? (
        <span aria-hidden="true" className="absolute bottom-1 left-1/2 h-[3px] w-4 -translate-x-1/2 rounded-full bg-violet-600" />
      ) : null}
    </Link>
  );
}
