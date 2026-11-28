import Image from "next/image";
import { ButtonLink } from "@/components/ui/Button";
import { Container } from "@/components/ui/Container";
import { Eyebrow } from "@/components/ui/Eyebrow";
import { IconHeart, IconLock, IconPlane, IconReply, IconShield, IconGauge, IconSparkle, IconCheck } from "@/components/ui/Icons";
import { cn } from "@/lib/cn";

const trust = [
  { icon: IconShield, label: "Official Instagram connection" },
  { icon: IconReply, label: "One private reply per matching comment" },
  { icon: IconGauge, label: "Clear plan and usage limits" },
];

export function Hero() {
  return (
    <section aria-labelledby="hero-title" className="relative -mt-16 overflow-hidden pt-16">
      {/* Ambient light */}
      <div aria-hidden="true" className="pointer-events-none absolute inset-0 -z-10">
        <div className="absolute inset-0 bg-[radial-gradient(60%_55%_at_78%_38%,#efe9ff_0%,rgba(246,243,255,0.6)_45%,rgba(255,255,255,0)_75%)]" />
        <div className="absolute inset-0 bg-[radial-gradient(rgba(109,74,255,0.13)_1px,transparent_1.2px)] [background-size:22px_22px] [mask-image:radial-gradient(70%_60%_at_75%_40%,black,transparent_75%)]" />
        <div className="absolute inset-x-0 bottom-0 h-40 bg-gradient-to-b from-transparent to-white" />
      </div>

      <Container className="grid items-center gap-x-10 gap-y-12 pb-16 pt-10 sm:pt-14 lg:min-h-[640px] lg:grid-cols-[minmax(0,1.04fr)_minmax(0,1fr)] lg:pb-20 lg:pt-8 xl:gap-x-16">
        <div className="relative z-10 max-w-[600px]">
          <div className="anim-rise" style={{ animationDelay: "40ms" }}>
            <Eyebrow className="max-[400px]:text-[0.66rem] max-[400px]:tracking-[0.05em]">Instagram Comment-to-DM Automation</Eyebrow>
          </div>
          <h1 id="hero-title" className="t-hero mt-6 text-ink-950">
            Turn Instagram <br className="hidden min-[400px]:inline" />
            <span className="text-gradient">Comments</span> Into <br />
            <span className="text-gradient">Customers</span>
          </h1>
          <p className="t-lead mt-6 max-w-[30rem] text-ink-700 anim-rise" style={{ animationDelay: "160ms" }}>
            Automatically send a private DM when someone comments on your Instagram posts.
          </p>
          <div className="mt-8 flex flex-col gap-3 min-[420px]:flex-row anim-rise" style={{ animationDelay: "240ms" }}>
            <ButtonLink href="/signup" size="lg" arrow>
              Get Started
            </ButtonLink>
            <ButtonLink href="/how-it-works" variant="secondary" size="lg">
              See How It Works
            </ButtonLink>
          </div>
          <ul className="mt-9 grid gap-3 anim-rise" style={{ animationDelay: "320ms" }}>
            {trust.map(({ icon: Icon, label }) => (
              <li key={label} className="flex items-center gap-2.5 text-[0.875rem] font-medium text-ink-700">
                <span className="grid size-7 shrink-0 place-items-center rounded-full bg-white text-violet-700 ring-1 ring-lavender-200">
                  <Icon className="size-[15px]" />
                </span>
                {label}
              </li>
            ))}
          </ul>
        </div>

        <div className="hs-wrap relative mx-auto w-full max-w-[400px] sm:max-w-[520px] lg:max-w-[600px]">
          <HeroScene />
        </div>
      </Container>
    </section>
  );
}

function HeroScene() {
  return (
    <div className="hs-scene" role="img" aria-label="Illustration: a follower comments the keyword GUIDE on a post, and Beevo sends them one private reply with a link.">
      <div className="hs-glow" />
      <svg className="hs-orbit" viewBox="0 0 100 100" aria-hidden="true">
        <circle cx="50" cy="50" r="49" fill="none" stroke="#c7b8ff" strokeOpacity=".55" strokeWidth=".25" />
        <circle cx="50" cy="50" r="38" fill="none" stroke="#c7b8ff" strokeOpacity=".4" strokeWidth=".2" strokeDasharray=".6 1.6" />
      </svg>

      {/* Platform (built in SVG so the mascot can hover independently) */}
      <svg className={cn("hs-platform", "anim-pop")} style={{ animationDelay: "120ms" }} viewBox="0 0 320 110" aria-hidden="true">
        <defs>
          <linearGradient id="pf-side" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="#e9e3fb" />
            <stop offset="1" stopColor="#d4caf3" />
          </linearGradient>
          <radialGradient id="pf-top" cx="45%" cy="35%" r="75%">
            <stop offset="0" stopColor="#ffffff" />
            <stop offset=".7" stopColor="#f7f4ff" />
            <stop offset="1" stopColor="#ebe5fd" />
          </radialGradient>
          <linearGradient id="pf-ring" x1="0" x2="1">
            <stop offset="0" stopColor="#9a82ff" />
            <stop offset=".5" stopColor="#d6c9ff" />
            <stop offset="1" stopColor="#c23bd4" />
          </linearGradient>
          <filter id="pf-blur" x="-20%" y="-50%" width="140%" height="200%">
            <feGaussianBlur stdDeviation="5" />
          </filter>
        </defs>
        <ellipse cx="160" cy="80" rx="150" ry="26" fill="#6d4aff" opacity=".22" filter="url(#pf-blur)" />
        <path d="M14 44v22c0 16 65 30 146 30s146-14 146-30V44z" fill="url(#pf-side)" />
        <ellipse className="anim-ring" cx="160" cy="66" rx="146" ry="30" fill="none" stroke="url(#pf-ring)" strokeWidth="2.4" opacity=".9" />
        <ellipse cx="160" cy="66" rx="146" ry="30" fill="none" stroke="#b9a6ff" strokeWidth="7" opacity=".25" filter="url(#pf-blur)" />
        <ellipse cx="160" cy="44" rx="146" ry="30" fill="url(#pf-top)" />
        <ellipse cx="160" cy="44" rx="146" ry="30" fill="none" stroke="#ffffff" strokeWidth="1.2" />
        <ellipse cx="160" cy="44" rx="104" ry="20" fill="none" stroke="#ddd2ff" strokeWidth="1" opacity=".8" />
      </svg>
      <div className={cn("hs-shadow", "anim-shadow")} aria-hidden="true" />

      <div className={cn("hs-mascot", "anim-float")}>
        <Image
          src="/images/mascot-hero.png"
          alt=""
          width={1026}
          height={1010}
          preload
          fetchPriority="high"
          quality={85}
          sizes="(min-width: 1280px) 330px, (min-width: 1024px) 28vw, (min-width: 640px) 290px, 60vw"
        />
      </div>

      {/* Flight path: comment → reply */}
      <svg className={cn("hs-path", "hs-path-narrow")} viewBox="0 0 100 140" preserveAspectRatio="none" aria-hidden="true">
        <path d="M64 10 C 88 6, 100 30, 95 58 S 84 88, 80 96" fill="none" stroke="#8466ff" strokeWidth="1.6" strokeLinecap="round" strokeDasharray="2 5" vectorEffect="non-scaling-stroke" className="anim-dash" />
      </svg>
      <svg className={cn("hs-path", "hs-path-wide")} viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
        <path d="M43 12 C 56 -3, 86 0, 93 24 S 88 52, 79 60" fill="none" stroke="#8466ff" strokeWidth="1.8" strokeLinecap="round" strokeDasharray="2 6" vectorEffect="non-scaling-stroke" className="anim-dash" />
        <circle cx="43" cy="12" r=".9" fill="#6d4aff" />
        <circle cx="79" cy="60" r=".9" fill="#6d4aff" />
      </svg>

      {/* Reaction + plane */}
      <div className={cn("hs-heart", "anim-pop")} style={{ animationDelay: "700ms" }} aria-hidden="true">
        <div className="anim-drift grid aspect-square w-full place-items-center rounded-full bg-gradient-to-br from-[#ff5f9e] to-[#c23bd4] text-white shadow-[0_12px_24px_-10px_rgba(194,59,212,0.7)] ring-4 ring-white" style={{ ["--r" as string]: "-8deg" }}>
          <IconHeart className="w-[48%]" />
        </div>
      </div>
      <div className={cn("hs-plane", "anim-pop")} style={{ animationDelay: "900ms" }} aria-hidden="true">
        <div className="anim-drift grid aspect-square w-full place-items-center rounded-2xl bg-white text-violet-600 shadow-float ring-1 ring-lavender-200" style={{ animationDelay: "1.2s", ["--r" as string]: "8deg" }}>
          <IconPlane className="w-[50%] translate-x-[-4%]" />
        </div>
      </div>

      {/* Sparkles */}
      <IconSparkle className="anim-twinkle absolute left-[18%] top-[56%] w-[3.2%] text-honey-400" />
      <IconSparkle className="anim-twinkle absolute right-[24%] top-[3%] w-[2.6%] text-violet-500" style={{ animationDelay: "1.1s" }} />
      <IconSparkle className="anim-twinkle absolute left-[6%] bottom-[18%] w-[2.2%] text-violet-400" style={{ animationDelay: "2s" }} />

      {/* Comment card */}
      <div className={cn("hs-comment", "hs-card", "anim-pop")} style={{ animationDelay: "380ms" }}>
        <div className="rounded-[1.15em] border border-white bg-white/95 p-[0.95em] shadow-float ring-1 ring-line/70">
          <div className="flex items-center gap-[0.65em]">
            <span className="grid size-[2.35em] shrink-0 place-items-center rounded-full bg-[conic-gradient(from_200deg,#ffc94a,#ff5f9e,#c23bd4,#6d4aff,#ffc94a)] p-[0.14em]">
              <span className="grid size-full place-items-center rounded-full bg-lavender-100 text-[0.85em] font-bold text-violet-700">
                <svg viewBox="0 0 24 24" className="w-[62%]" aria-hidden="true">
                  <circle cx="12" cy="9" r="4" fill="currentColor" opacity=".8" />
                  <path d="M4.5 20c1.3-3.6 4.1-5.2 7.5-5.2s6.2 1.6 7.5 5.2" fill="currentColor" opacity=".55" />
                </svg>
              </span>
            </span>
            <div className="min-w-0 leading-tight">
              <p className="truncate text-[0.95em] font-semibold text-ink-950">A follower</p>
              <p className="truncate text-[0.82em] text-ink-500">commented on your post</p>
            </div>
          </div>
          <p className="mt-[0.75em] text-[1.02em] font-medium text-ink-950">
            <span className="rounded-[0.4em] bg-lavender-100 px-[0.35em] py-[0.05em] font-bold text-violet-700">GUIDE</span> please! 🙌
          </p>
          <div className="mt-[0.8em] flex items-center justify-between border-t border-line pt-[0.65em]">
            <span className="inline-flex items-center gap-[0.35em] text-[0.8em] font-semibold text-mint-700">
              <IconCheck className="w-[1.15em]" strokeWidth={2.4} /> Keyword matched
            </span>
            <IconHeart className="w-[1.1em] text-[#ff5f9e]" />
          </div>
        </div>
      </div>

      {/* Reply card */}
      <div className={cn("hs-reply", "hs-card", "anim-pop")} style={{ animationDelay: "620ms" }}>
        <div className="rounded-[1.15em] border border-white bg-white p-[0.95em] shadow-float ring-1 ring-line/70">
          <div className="flex items-center justify-between gap-2">
            <span className="inline-flex items-center gap-[0.45em] text-[0.82em] font-semibold text-ink-700">
              <span className="grid size-[1.7em] place-items-center rounded-full bg-lavender-100 text-violet-700">
                <IconLock className="w-[62%]" strokeWidth={2.1} />
              </span>
              Private reply
            </span>
            <span className="inline-flex items-center gap-[0.35em] rounded-full bg-mint-50 px-[0.6em] py-[0.2em] text-[0.78em] font-semibold text-mint-700">
              <span className="size-[0.45em] rounded-full bg-mint-500" />
              Sent
            </span>
          </div>
          <div className="mt-[0.75em] rounded-[1em] rounded-br-[0.35em] bg-[linear-gradient(120deg,#6d4aff,#8b3fe6_60%,#a93bd9)] px-[0.9em] py-[0.7em] text-[0.98em] leading-snug text-white shadow-[0_10px_20px_-12px_rgba(91,54,242,0.8)]">
            Here’s the guide you asked for 👇
            <span className="mt-[0.3em] block truncate font-semibold underline decoration-white/50 underline-offset-2">yourwebsite.com/guide</span>
          </div>
          <p className="mt-[0.55em] text-right text-[0.76em] text-ink-500">Sent once · via your automation</p>
        </div>
      </div>
    </div>
  );
}
