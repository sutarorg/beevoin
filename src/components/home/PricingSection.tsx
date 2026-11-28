import Link from "next/link";
import { Container } from "@/components/ui/Container";
import { SectionHeading } from "@/components/ui/SectionHeading";
import { PricingCards } from "@/components/pricing/PricingCards";
import { IconArrowRight } from "@/components/ui/Icons";
import { coreFeatures } from "@/content/pricing";

export function PricingSection() {
  return (
    <section id="pricing" aria-labelledby="pricing-title" className="relative overflow-hidden py-20 lg:py-28">
      <div aria-hidden="true" className="pointer-events-none absolute inset-x-0 top-0 -z-10 h-[520px] bg-[radial-gradient(50%_60%_at_50%_0%,#f3efff,rgba(255,255,255,0))]" />
      <Container>
        <SectionHeading
          id="pricing-title"
          eyebrow="Pricing"
          title="Simple, Transparent Pricing"
          description="Choose the plan that fits your Instagram activity."
          className="mb-10"
        />
        <PricingCards />
        <PlanFootnote />
      </Container>
    </section>
  );
}

export function PlanFootnote({ showLink = true }: { showLink?: boolean }) {
  return (
    <div className="mx-auto mt-12 max-w-[1120px] rounded-[24px] border border-line bg-mist p-6 sm:p-7">
      <div className="flex flex-col gap-6 lg:flex-row lg:items-start lg:justify-between">
        <div className="max-w-[340px]">
          <p className="font-display text-[1.05rem] font-bold text-ink-950">Every plan includes the same core features</p>
          <p className="mt-1.5 text-[0.875rem] leading-relaxed text-ink-500">
            Plans differ only in limits, data export and support priority.
          </p>
        </div>
        <ul className="grid flex-1 gap-x-6 gap-y-2.5 sm:grid-cols-2 lg:max-w-[640px]">
          {coreFeatures.map((f) => (
            <li key={f} className="flex items-start gap-2.5 text-[0.875rem] text-ink-700">
              <svg aria-hidden="true" viewBox="0 0 12 12" className="mt-[5px] size-2.5 shrink-0 text-violet-600">
                <path d="M6 .8l4.5 2.6v5.2L6 11.2 1.5 8.6V3.4z" fill="currentColor" />
              </svg>
              {f}
            </li>
          ))}
        </ul>
      </div>
      <div className="mt-6 flex flex-col gap-3 border-t border-line pt-5 text-[0.8125rem] text-ink-500 sm:flex-row sm:items-center sm:justify-between">
        <p>
          No free plan or free trial. Prices in INR; any applicable taxes are shown before you pay. Only successful private replies count toward your allowance.
        </p>
        {showLink ? (
          <Link href="/pricing" className="inline-flex shrink-0 items-center gap-1.5 font-semibold text-violet-700 hover:text-violet-800">
            Full pricing details <IconArrowRight className="size-4" />
          </Link>
        ) : null}
      </div>
    </div>
  );
}
