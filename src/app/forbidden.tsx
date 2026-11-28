import type { Metadata } from "next";
import Link from "next/link";
import { Logo } from "@/components/brand/Logo";
import { IconLock } from "@/components/ui/Icons";
import { primaryBtn, secondaryBtn } from "@/components/dashboard/ui";
import { logout } from "@/app/actions/auth";

export const metadata: Metadata = { title: "Access denied", robots: { index: false, follow: false } };

/** Rendered (HTTP 403) when a signed-in user without the backend admin role opens /admin. No admin data is fetched. */
export default function Forbidden() {
  return (
    <main id="main" className="grid min-h-dvh place-items-center bg-[#f6f4fd] px-5 py-12">
      <div className="w-full max-w-[460px] rounded-[24px] border border-line bg-white p-7 shadow-soft sm:p-9">
        <Logo height={24} href="/" />
        <span aria-hidden="true" className="mt-8 grid size-12 place-items-center rounded-2xl bg-lavender-50 text-violet-700 ring-1 ring-inset ring-lavender-200">
          <IconLock className="size-6" />
        </span>
        <p className="mt-5 text-[0.75rem] font-semibold uppercase tracking-[0.08em] text-ink-500">Error 403</p>
        <h1 className="mt-1 font-display text-[1.6rem] font-extrabold leading-tight tracking-[-0.025em] text-ink-950">This area is for Beevo administrators</h1>
        <p className="mt-3 text-[0.95rem] leading-relaxed text-ink-700">
          You’re signed in, but this account doesn’t have admin access. Nothing from the admin area was loaded. If you think this is wrong, ask an existing Beevo administrator to check your role.
        </p>
        <div className="mt-7 flex flex-col gap-2 sm:flex-row">
          <Link href="/dashboard" className={primaryBtn}>Go to your dashboard</Link>
          <form action={logout}>
            <button type="submit" className={`${secondaryBtn} w-full`}>Log out</button>
          </form>
        </div>
      </div>
    </main>
  );
}
