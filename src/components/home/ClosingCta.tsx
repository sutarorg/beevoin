import Image from "next/image";
import { Container } from "@/components/ui/Container";
import { ButtonLink } from "@/components/ui/Button";
import { Reveal } from "@/components/ui/Reveal";
import { IconSparkle } from "@/components/ui/Icons";

export function ClosingCta({
  title = "Ready to Turn Comments Into Conversations?",
  text = "Set up your Instagram comment-to-DM automation with Beevo.",
}: {
  title?: string;
  text?: string;
}) {
  return (
    <section aria-labelledby="cta-title" className="relative overflow-hidden bg-night-950 text-white">
      <div aria-hidden="true" className="pointer-events-none absolute inset-0">
        <div className="absolute inset-0 bg-[radial-gradient(55%_90%_at_78%_50%,rgba(109,74,255,0.55),rgba(11,9,40,0)_70%)]" />
        <div className="absolute inset-0 bg-[radial-gradient(35%_60%_at_95%_100%,rgba(194,59,212,0.35),transparent_70%)]" />
        <div className="absolute inset-0 bg-[radial-gradient(rgba(255,255,255,0.08)_1px,transparent_1.2px)] [background-size:24px_24px] [mask-image:radial-gradient(60%_80%_at_75%_50%,black,transparent_75%)]" />
      </div>
      <Container className="relative grid items-center gap-8 py-20 lg:grid-cols-[minmax(0,1.05fr)_minmax(0,1fr)] lg:py-24">
        <div className="max-w-[560px]">
          <h2 id="cta-title" className="t-h2 text-balance text-white">
            {title}
          </h2>
          <p className="t-lead mt-5 max-w-[30rem] text-night-200">{text}</p>
          <div className="mt-9 flex flex-col gap-3 min-[420px]:flex-row">
            <ButtonLink href="/signup" variant="light" size="lg" arrow>
              Get Started
            </ButtonLink>
            <ButtonLink href="/pricing" variant="outline-light" size="lg">
              View Pricing
            </ButtonLink>
          </div>
        </div>
        <Reveal className="relative mx-auto w-full max-w-[520px]">
          <svg aria-hidden="true" viewBox="0 0 520 320" className="absolute inset-0 h-full w-full">
            <path d="M10 300 C 120 300, 150 210, 240 190" fill="none" stroke="#9a82ff" strokeOpacity=".6" strokeWidth="1.8" strokeDasharray="3 8" strokeLinecap="round" className="anim-dash" />
          </svg>
          <div className="anim-float relative">
            <Image
              src="/images/mascot-send.png"
              alt="Beevo mascot launching a violet paper plane"
              width={1476}
              height={1020}
              sizes="(min-width: 1024px) 480px, 90vw"
              className="h-auto w-full drop-shadow-[0_30px_40px_rgba(0,0,0,0.45)]"
            />
          </div>
          <IconSparkle className="anim-twinkle absolute right-[6%] top-[8%] w-5 text-honey-400" />
          <IconSparkle className="anim-twinkle absolute left-[12%] top-[18%] w-3.5 text-violet-400" style={{ animationDelay: "1.4s" }} />
        </Reveal>
      </Container>
      <div aria-hidden="true" className="relative mx-auto h-px max-w-[1200px] bg-gradient-to-r from-transparent via-white/15 to-transparent" />
    </section>
  );
}
