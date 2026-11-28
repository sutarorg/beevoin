import Image from "next/image";
import { Container } from "@/components/ui/Container";
import { Eyebrow } from "@/components/ui/Eyebrow";
import { Reveal } from "@/components/ui/Reveal";
import { ButtonLink } from "@/components/ui/Button";
import { IconPlane, IconUser, IconCheck, IconLock } from "@/components/ui/Icons";

export const steps = [
  {
    n: "01",
    title: "Connect Instagram",
    text: "Connect your eligible professional account securely.",
  },
  {
    n: "02",
    title: "Create Automation",
    text: "Select your content, choose a trigger, and write your reply.",
  },
  {
    n: "03",
    title: "Publish & Monitor",
    text: "Publish your automation and check its delivery status.",
  },
];

export function HowItWorks({ showLink = true }: { showLink?: boolean }) {
  return (
    <section aria-labelledby="how-title" className="px-0 sm:px-3 lg:px-4">
      <div className="relative overflow-hidden bg-[#4a27d6] text-white sm:rounded-[36px] lg:rounded-[44px]">
        {/* Layered light, not blobs: one deep base, one top glow, one magenta edge */}
        <div aria-hidden="true" className="pointer-events-none absolute inset-0">
          <div className="absolute inset-0 bg-[linear-gradient(160deg,#3a1fb8_0%,#5b36f2_45%,#7a3be6_75%,#a33bd6_100%)]" />
          <div className="absolute inset-x-0 top-0 h-[60%] bg-[radial-gradient(60%_80%_at_50%_0%,rgba(255,255,255,0.22),transparent_70%)]" />
          <svg className="absolute inset-0 h-full w-full opacity-[0.07]" aria-hidden="true">
            <defs>
              <pattern id="hiw-hex" width="34" height="30" patternUnits="userSpaceOnUse">
                <path d="M17 1l15 8.5v17L17 35 2 26.5v-17z" fill="none" stroke="white" strokeWidth="1" />
              </pattern>
              <radialGradient id="hiw-fade" cx="50%" cy="40%" r="60%">
                <stop offset="0" stopColor="white" />
                <stop offset="1" stopColor="white" stopOpacity="0" />
              </radialGradient>
              <mask id="hiw-mask">
                <rect width="100%" height="100%" fill="url(#hiw-fade)" />
              </mask>
            </defs>
            <rect width="100%" height="100%" fill="url(#hiw-hex)" mask="url(#hiw-mask)" />
          </svg>
        </div>

        <Container className="relative py-20 lg:py-24">
          <div className="mx-auto flex max-w-[640px] flex-col items-center gap-4 text-center">
            <Eyebrow tone="dark">How It Works</Eyebrow>
            <h2 id="how-title" className="t-h2 text-balance text-white">
              Get Started in 3 Simple Steps
            </h2>
          </div>

          <ol className="relative mt-14 grid gap-12 md:mt-16 md:grid-cols-3 md:gap-6 lg:gap-10">
            {/* Desktop connector */}
            <svg aria-hidden="true" className="pointer-events-none absolute left-[16.6%] right-[16.6%] top-[96px] hidden h-10 w-[66.8%] md:block" viewBox="0 0 600 40" preserveAspectRatio="none">
              <path d="M0 20 C 100 -6, 200 46, 300 20 S 500 -6, 600 20" fill="none" stroke="white" strokeOpacity=".55" strokeWidth="1.6" strokeDasharray="3 7" strokeLinecap="round" vectorEffect="non-scaling-stroke" className="anim-dash" />
            </svg>
            {/* Mobile connector */}
            <span aria-hidden="true" className="absolute bottom-10 left-[27px] top-10 w-px border-l border-dashed border-white/40 md:hidden" />

            {steps.map((step, i) => (
              <Reveal as="li" key={step.n} delay={i * 110} className="relative pl-[72px] md:pl-0 md:text-center">
                <div className="relative mx-auto mb-7 hidden h-[192px] w-full max-w-[280px] md:block">
                  <span aria-hidden="true" className="absolute inset-x-[10%] bottom-0 top-[6%] rounded-full bg-[radial-gradient(closest-side,rgba(255,255,255,0.28),rgba(255,255,255,0.06)_60%,transparent)]" />
                  <StepVisual index={i} />
                </div>
                <span className="absolute left-0 top-0 grid size-14 place-items-center rounded-2xl bg-white font-display text-[1.05rem] font-extrabold text-violet-700 shadow-[0_14px_30px_-14px_rgba(0,0,0,0.5)] md:static md:mx-auto md:mb-4 md:size-11 md:rounded-full md:text-[0.95rem]">
                  {step.n}
                </span>
                <div className="md:hidden">
                  <div className="relative mb-4 h-[150px] max-w-[260px]">
                    <span aria-hidden="true" className="absolute inset-0 rounded-full bg-[radial-gradient(closest-side,rgba(255,255,255,0.24),transparent)]" />
                    <StepVisual index={i} />
                  </div>
                </div>
                <h3 className="t-h3 text-white">{step.title}</h3>
                <p className="mx-auto mt-2 max-w-[280px] text-[0.95rem] leading-relaxed text-white/80 md:mx-auto">{step.text}</p>
              </Reveal>
            ))}
          </ol>

          {showLink ? (
            <div className="mt-14 flex justify-center">
              <ButtonLink href="/how-it-works" variant="light" size="md" arrow>
                See the full setup guide
              </ButtonLink>
            </div>
          ) : null}
        </Container>
      </div>
    </section>
  );
}

function StepVisual({ index }: { index: number }) {
  if (index === 0) return <ConnectCard />;
  if (index === 2)
    return (
      <Image src="/images/step-launch.png" alt="" width={615} height={622} sizes="200px" className="anim-drift relative mx-auto h-full w-auto max-w-full object-contain drop-shadow-[0_20px_30px_rgba(20,8,80,0.35)]" style={{ animationDelay: "1.6s" }} />
    );
  return <WorkflowCard />;
}

/** Step 1 — an authorisation summary, built in code (no third-party logos). */
function ConnectCard() {
  const perms = ["Read comments on your posts", "Send private replies"];
  return (
    <div aria-hidden="true" className="anim-drift relative mx-auto flex h-full max-w-[236px] items-center" style={{ ["--r" as string]: "2deg" }}>
      <div className="w-full rounded-[18px] bg-white p-3 text-left text-ink-950 shadow-[0_24px_40px_-18px_rgba(20,8,80,0.6)]">
        <div className="flex items-center gap-2.5">
          <span className="relative grid size-9 place-items-center rounded-full bg-[conic-gradient(from_200deg,#6d4aff,#c23bd4,#ffc94a,#6d4aff)] p-[2px]">
            <span className="grid size-full place-items-center rounded-full bg-white">
              <IconUser className="size-4 text-ink-700" />
            </span>
          </span>
          <span className="leading-tight">
            <span className="block text-[11.5px] font-semibold">Professional account</span>
            <span className="block text-[10.5px] text-ink-500">Business or Creator</span>
          </span>
        </div>
        <ul className="mt-2.5 grid gap-1.5 rounded-xl bg-mist p-2 ring-1 ring-line">
          {perms.map((p) => (
            <li key={p} className="flex items-center gap-1.5 text-[10.5px] font-medium text-ink-800">
              <span className="grid size-3.5 place-items-center rounded-full bg-mint-500 text-white">
                <IconCheck className="size-2.5" strokeWidth={3} />
              </span>
              {p}
            </li>
          ))}
        </ul>
        <div className="mt-2.5 flex items-center justify-between">
          <span className="flex items-center gap-1 text-[10.5px] font-medium text-ink-500">
            <IconLock className="size-3 text-violet-600" /> No password shared
          </span>
          <span className="rounded-full bg-violet-700 px-2.5 py-1 text-[10.5px] font-semibold text-white">Approve</span>
        </div>
      </div>
    </div>
  );
}

/** Step 2 — a compact automation configuration, built in code. */
function WorkflowCard() {
  return (
    <div aria-hidden="true" className="anim-drift relative mx-auto flex h-full max-w-[236px] items-center" style={{ animationDelay: ".8s", ["--r" as string]: "-3deg" }}>
      <div className="w-full rounded-[18px] bg-white p-3 text-left text-ink-950 shadow-[0_24px_40px_-18px_rgba(20,8,80,0.6)]">
        <div className="flex items-center gap-2.5 rounded-xl bg-mist p-2 ring-1 ring-line">
          <span className="size-8 rounded-lg bg-gradient-to-br from-[#ffd977] to-[#ff8fb1]" />
          <span className="text-[11.5px] font-semibold">Selected post</span>
          <span className="ml-auto grid size-4 place-items-center rounded-full bg-violet-600 text-[9px] text-white">✓</span>
        </div>
        <div className="my-1 ml-6 h-2.5 w-px border-l border-dashed border-violet-400" />
        <div className="flex items-center gap-1.5 rounded-xl bg-mist p-2 ring-1 ring-line">
          <span className="text-[11px] font-medium text-ink-500">Keyword</span>
          <span className="rounded-md bg-lavender-100 px-1.5 py-0.5 text-[10.5px] font-bold text-violet-700">GUIDE</span>
        </div>
        <div className="my-1 ml-6 h-2.5 w-px border-l border-dashed border-violet-400" />
        <div className="rounded-xl rounded-br-sm bg-[linear-gradient(120deg,#6d4aff,#a93bd9)] p-2 text-[11px] leading-snug text-white">
          Here’s your guide 👇
        </div>
        <div className="mt-2.5 flex items-center justify-between">
          <span className="flex items-center gap-1 text-[10.5px] font-medium text-ink-500">
            <IconPlane className="size-3 text-violet-600" /> 1 reply per comment
          </span>
          <span className="rounded-full bg-violet-700 px-2.5 py-1 text-[10.5px] font-semibold text-white">Publish</span>
        </div>
      </div>
    </div>
  );
}
