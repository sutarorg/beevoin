import Image from "next/image";
import Link from "next/link";
import { Container } from "@/components/ui/Container";
import { SectionHeading } from "@/components/ui/SectionHeading";
import { Reveal } from "@/components/ui/Reveal";
import { IconInfo, IconArrowRight } from "@/components/ui/Icons";
import { features, deliveryNote } from "@/content/features";

export function Features() {
  return (
    <section id="features" aria-labelledby="features-title" className="relative pb-20 pt-6 lg:pb-28">
      <Container>
        <SectionHeading
          id="features-title"
          eyebrow="Features"
          title={
            <>
              Everything it needs. <span className="text-gradient">Nothing it doesn’t.</span>
            </>
          }
          description="Beevo does one job well: a timely private reply to the people who asked for it."
        />
        <ul className="mt-14 grid gap-5 sm:grid-cols-2 lg:grid-cols-3 lg:gap-6">
          {features.map((f, i) => (
            <Reveal as="li" key={f.id} delay={(i % 3) * 80}>
              <article className="group relative flex h-full flex-col overflow-hidden rounded-[24px] border border-line bg-white transition-[border-color,box-shadow,transform] duration-300 hover:-translate-y-1 hover:border-lavender-300 hover:shadow-float">
                <div className="relative grid h-[200px] place-items-center overflow-hidden bg-[radial-gradient(70%_80%_at_50%_45%,#ffffff_0%,#f6f3ff_60%,#eee8ff_100%)] lg:h-[212px]">
                  <span aria-hidden="true" className="absolute left-4 top-4 font-display text-[0.8rem] font-bold tracking-[0.04em] text-violet-700/70">
                    {String(i + 1).padStart(2, "0")}
                  </span>
                  <span aria-hidden="true" className="absolute bottom-6 left-1/2 h-4 w-[46%] -translate-x-1/2 rounded-[50%] bg-[radial-gradient(closest-side,rgba(76,52,180,0.22),transparent)]" />
                  <Image
                    src={f.image}
                    alt=""
                    width={f.imageWidth}
                    height={f.imageHeight}
                    sizes="240px"
                    className="relative h-[150px] w-auto max-w-[78%] object-contain transition-transform duration-500 ease-out group-hover:-translate-y-1.5 group-hover:scale-[1.03] lg:h-[160px]"
                  />
                </div>
                <div className="flex flex-1 flex-col p-6 pt-5">
                  <h3 className="t-h3 text-ink-950">{f.title}</h3>
                  <p className="mt-2 text-[0.95rem] leading-relaxed text-ink-700">{f.short}</p>
                </div>
              </article>
            </Reveal>
          ))}
        </ul>
        <div className="mx-auto mt-10 flex max-w-3xl flex-col items-center gap-4 text-center sm:flex-row sm:text-left">
          <span className="grid size-9 shrink-0 place-items-center rounded-full bg-lavender-50 text-violet-700 ring-1 ring-lavender-200">
            <IconInfo className="size-[18px]" />
          </span>
          <p className="text-[0.875rem] leading-relaxed text-ink-500">{deliveryNote}</p>
          <Link href="/features" className="inline-flex shrink-0 items-center gap-1.5 text-[0.9rem] font-semibold text-violet-700 hover:text-violet-800">
            All features <IconArrowRight className="size-4" />
          </Link>
        </div>
      </Container>
    </section>
  );
}
