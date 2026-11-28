import Link from "next/link";
import { Logo } from "@/components/brand/Logo";
import { Container } from "@/components/ui/Container";
import { footerNav, site } from "@/lib/site";

export function Footer() {
  return (
    <footer className="relative overflow-hidden bg-night-950 text-night-200">
      <HexField />
      <Container className="relative">
        <div className="grid gap-12 py-16 lg:grid-cols-[1.1fr_2fr] lg:gap-16 lg:py-20">
          <div className="max-w-sm">
            <Logo tone="light" height={28} />
            <p className="mt-5 text-[0.95rem] leading-relaxed text-night-200">
              Beevo sends one configured private reply when someone comments on your selected eligible Instagram posts.
              Designed for creators, coaches and growing businesses in India.
            </p>
            {site.socialProfiles.length > 0 ? (
              <ul className="mt-6 flex gap-3">
                {site.socialProfiles.map((s) => (
                  <li key={s.href}>
                    <a href={s.href} rel="me noopener" target="_blank" className="text-sm text-white hover:underline">
                      {s.label}
                    </a>
                  </li>
                ))}
              </ul>
            ) : null}
          </div>
          <nav aria-label="Footer" className="grid grid-cols-2 gap-x-6 gap-y-10 sm:grid-cols-3 lg:grid-cols-5">
            {footerNav.map((group) => (
              <div key={group.title}>
                <h2 className="text-[0.8125rem] font-semibold uppercase tracking-[0.08em] text-white">{group.title}</h2>
                <ul className="mt-4 grid gap-2.5">
                  {group.links.map((l) => (
                    <li key={l.href}>
                      <Link
                        href={l.href}
                        className="inline-block py-0.5 text-[0.9rem] text-night-300 transition-colors hover:text-white"
                      >
                        {l.label}
                      </Link>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </nav>
        </div>
        <div className="flex flex-col gap-3 border-t border-white/10 py-7 text-[0.8125rem] text-night-300 sm:flex-row sm:items-center sm:justify-between">
          <p>
            © {new Date().getFullYear()} Beevo. Prices in INR.
          </p>
          <p className="max-w-xl sm:text-right">
            Instagram is a trademark of Meta Platforms, Inc. Beevo is an independent product and is not affiliated with or endorsed by Meta.
          </p>
        </div>
      </Container>
    </footer>
  );
}

function HexField() {
  return (
    <svg aria-hidden="true" className="pointer-events-none absolute -right-24 -top-24 h-[420px] w-[520px] opacity-[0.07]" viewBox="0 0 260 210">
      <defs>
        <pattern id="hex" width="30" height="26" patternUnits="userSpaceOnUse" patternTransform="scale(1)">
          <path d="M15 1l13 7.5v15L15 31 2 23.5v-15z" fill="none" stroke="white" strokeWidth="1" />
        </pattern>
        <radialGradient id="hexfade" cx="70%" cy="30%" r="70%">
          <stop offset="0" stopColor="white" />
          <stop offset="1" stopColor="white" stopOpacity="0" />
        </radialGradient>
        <mask id="hexmask">
          <rect width="260" height="210" fill="url(#hexfade)" />
        </mask>
      </defs>
      <rect width="260" height="210" fill="url(#hex)" mask="url(#hexmask)" />
    </svg>
  );
}
