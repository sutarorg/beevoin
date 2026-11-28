import Image from "next/image";
import Link from "next/link";
import { PageHero } from "@/components/content/PageHero";
import { Container } from "@/components/ui/Container";
import { ButtonLink } from "@/components/ui/Button";
import { ClosingCta } from "@/components/home/ClosingCta";
import { IconInfo, IconX } from "@/components/ui/Icons";
import { features, deliveryNote } from "@/content/features";
import { pageMetadata } from "@/lib/seo";
import { cn } from "@/lib/cn";

export const metadata = pageMetadata({
  title: "Features: comment-to-DM, keyword triggers and delivery history",
  description:
    "Every Beevo feature explained: comment-to-DM for eligible Instagram posts, keyword and any-comment triggers, one private reply, automation management and delivery history.",
  path: "/features",
});

const notOffered = [
  "Public comment replies",
  "General DM automation or broadcasts",
  "Follow-up sequences",
  "Story or WhatsApp automation",
  "AI chatbots or AI-written replies",
  "CRM, shared inbox or team seats",
  "Campaign or revenue analytics",
  "Lead scraping",
];

export default function FeaturesPage() {
  return (
    <>
      <PageHero
        eyebrow="Features"
        title={<>One focused job, <span className="text-gradient">done carefully</span></>}
        description="Beevo sends one private reply to people who comment on your selected Instagram posts — and shows you exactly what happened."
      >
        <div className="mt-2 flex flex-wrap justify-center gap-3">
          <ButtonLink href="/signup" size="lg">Get Started</ButtonLink>
          <ButtonLink href="/pricing" variant="secondary" size="lg">View Pricing</ButtonLink>
        </div>
      </PageHero>

      <Container className="pb-8">
        <nav aria-label="Features on this page" className="mx-auto flex max-w-[980px] flex-wrap justify-center gap-2">
          {features.map((f) => (
            <a key={f.id} href={`#${f.id}`} className="rounded-full bg-white px-4 py-2 text-[0.875rem] font-medium text-ink-700 ring-1 ring-line hover:text-violet-700 hover:ring-lavender-300">
              {f.title}
            </a>
          ))}
        </nav>
      </Container>

      <div className="py-10">
        {features.map((f, i) => (
          <section key={f.id} id={f.id} aria-labelledby={`${f.id}-h`} className="scroll-mt-24 py-10 lg:py-14">
            <Container>
              <div className={cn("grid items-center gap-10 lg:grid-cols-2 lg:gap-16", i % 2 === 1 && "lg:[&>*:first-child]:order-2")}>
                <div className="relative grid aspect-[4/3] place-items-center overflow-hidden rounded-[28px] border border-line bg-[radial-gradient(70%_80%_at_50%_45%,#ffffff_0%,#f6f3ff_60%,#eee8ff_100%)]">
                  <span aria-hidden="true" className="absolute left-6 top-5 font-display text-[0.85rem] font-bold tracking-[0.04em] text-violet-700/70">
                    {String(i + 1).padStart(2, "0")}
                  </span>
                  <span aria-hidden="true" className="absolute bottom-[14%] left-1/2 h-6 w-[44%] -translate-x-1/2 rounded-[50%] bg-[radial-gradient(closest-side,rgba(76,52,180,0.22),transparent)]" />
                  <Image src={f.image} alt="" width={f.imageWidth} height={f.imageHeight} sizes="(min-width:1024px) 420px, 70vw" className="relative h-auto w-[68%] object-contain" />
                </div>
                <div>
                  <p className="t-eyebrow text-violet-700">Feature {String(i + 1).padStart(2, "0")}</p>
                  <h2 id={`${f.id}-h`} className="t-h2 mt-3 text-ink-950">{f.title}</h2>
                  <p className="t-lead mt-4 text-ink-800">{f.short}</p>
                  <div className="mt-5 grid gap-4 text-[0.98rem] leading-relaxed text-ink-700">
                    {f.details.map((d) => <p key={d}>{d}</p>)}
                  </div>
                  {f.limits?.length ? (
                    <div className="mt-6 rounded-2xl border border-line bg-mist p-5">
                      <p className="flex items-center gap-2 text-[0.85rem] font-semibold text-ink-950">
                        <IconInfo className="size-4 text-violet-700" /> Good to know
                      </p>
                      <ul className="mt-3 grid gap-2 text-[0.9rem] leading-relaxed text-ink-700">
                        {f.limits.map((l) => (
                          <li key={l} className="flex gap-2.5"><span aria-hidden="true" className="mt-2 size-1.5 shrink-0 rounded-full bg-violet-500" />{l}</li>
                        ))}
                      </ul>
                    </div>
                  ) : null}
                </div>
              </div>
            </Container>
          </section>
        ))}
      </div>

      <Container className="pb-20">
        <p className="mx-auto flex max-w-[760px] items-start gap-3 rounded-2xl border border-line bg-white p-5 text-[0.92rem] leading-relaxed text-ink-700">
          <IconInfo className="mt-0.5 size-5 shrink-0 text-violet-700" />
          <span>{deliveryNote}</span>
        </p>

        <section aria-labelledby="not-offered" className="mx-auto mt-16 max-w-[980px] rounded-[28px] bg-night-950 p-8 text-white sm:p-10">
          <div className="grid gap-8 md:grid-cols-[minmax(0,0.9fr)_minmax(0,1.1fr)] md:items-center">
            <div>
              <h2 id="not-offered" className="font-display text-[1.6rem] font-bold leading-tight tracking-[-0.02em]">What Beevo doesn’t do</h2>
              <p className="mt-3 text-[0.95rem] leading-relaxed text-night-200">
                Being focused keeps Beevo simple and inside Instagram’s rules. If you need these, Beevo isn’t the right tool — and we’d rather say so.
              </p>
              <Link href="/faq#basics" className="mt-4 inline-block text-[0.9rem] font-semibold text-white underline decoration-white/40 underline-offset-4 hover:decoration-white">Read the FAQ</Link>
            </div>
            <ul className="grid gap-2.5 sm:grid-cols-2">
              {notOffered.map((n) => (
                <li key={n} className="flex items-center gap-2.5 rounded-xl bg-white/[0.06] px-3.5 py-2.5 text-[0.9rem] text-night-200 ring-1 ring-white/10">
                  <IconX className="size-3.5 shrink-0 text-night-300" aria-hidden="true" /> {n}
                </li>
              ))}
            </ul>
          </div>
        </section>
      </Container>
      <ClosingCta />
    </>
  );
}
