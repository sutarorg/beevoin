import Image from "next/image";
import Link from "next/link";
import { Logo } from "@/components/brand/Logo";
import { IconCheck } from "@/components/ui/Icons";

const points = ["Official Instagram connection — no password shared", "One private reply per matching comment", "Clear plan and usage limits"];

export default function AuthLayout({ children }: LayoutProps<"/">) {
  return (
    <div className="min-h-dvh bg-white lg:grid lg:grid-cols-[minmax(0,1fr)_minmax(0,0.92fr)]">
      <div className="flex min-h-dvh flex-col px-5 py-6 sm:px-10">
        <header className="flex items-center justify-between">
          <Logo />
          <Link href="/" className="text-[0.875rem] font-semibold text-ink-700 hover:text-violet-700">← Back to site</Link>
        </header>
        <main id="main" className="flex flex-1 items-center justify-center py-12">
          <div className="w-full max-w-[420px]">{children}</div>
        </main>
        <footer className="flex flex-wrap gap-x-5 gap-y-2 text-[0.8125rem] text-ink-500">
          <Link href="/terms-of-service" className="hover:text-ink-950">Terms</Link>
          <Link href="/privacy-policy" className="hover:text-ink-950">Privacy</Link>
          <Link href="/help" className="hover:text-ink-950">Help</Link>
        </footer>
      </div>
      <aside aria-hidden="true" className="relative hidden overflow-hidden bg-night-950 lg:block">
        <div className="absolute inset-0 bg-[radial-gradient(70%_60%_at_50%_45%,rgba(109,74,255,0.55),transparent_70%),linear-gradient(160deg,#13103a,#0b0928)]" />
        <div className="absolute inset-0 bg-[radial-gradient(rgba(255,255,255,0.08)_1px,transparent_1.2px)] [background-size:22px_22px] [mask-image:radial-gradient(60%_60%_at_50%_45%,black,transparent)]" />
        <div className="relative flex h-full flex-col items-center justify-center px-12 text-white">
          <Image src="/images/mascot-hero.png" alt="" width={1026} height={1010} sizes="380px" loading="eager" className="anim-float h-auto w-[min(380px,70%)] drop-shadow-[0_40px_60px_rgba(0,0,0,0.45)]" />
          <ul className="mt-10 grid gap-3">
            {points.map((p) => (
              <li key={p} className="flex items-center gap-3 text-[0.95rem] text-night-200">
                <span className="grid size-6 place-items-center rounded-full bg-white/10 text-white ring-1 ring-white/20"><IconCheck className="size-3.5" strokeWidth={2.4} /></span>
                {p}
              </li>
            ))}
          </ul>
        </div>
      </aside>
    </div>
  );
}
