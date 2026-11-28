import Link from "next/link";
import { Fragment, type ReactNode } from "react";
import { PageHero } from "@/components/content/PageHero";
import { Container } from "@/components/ui/Container";
import { PricingCards } from "@/components/pricing/PricingCards";
import { PlanFootnote } from "@/components/home/PricingSection";
import { FaqList } from "@/components/content/FaqList";
import { ClosingCta } from "@/components/home/ClosingCta";
import { IconCheck } from "@/components/ui/Icons";
import { plans, coreFeatures, formatINR, formatCount, annualSaving } from "@/content/pricing";
import { faqGroups } from "@/content/faq";
import { pageMetadata } from "@/lib/seo";

export const metadata = pageMetadata({
  title: "Pricing: Starter ₹299, Growth ₹699, Pro ₹1,499 per month",
  description:
    "Transparent Beevo pricing in INR. Compare Instagram account, active automation and successful private reply limits. Annual plans cost 10× monthly. No free trial.",
  path: "/pricing",
});

const dash = <span className="text-ink-300" aria-label="Not included">—</span>;
const yes = (
  <span className="inline-grid size-6 place-items-center rounded-full bg-lavender-100 text-violet-700">
    <IconCheck className="size-3.5" strokeWidth={2.4} />
    <span className="sr-only">Included</span>
  </span>
);

export default function PricingPage() {
  const billingFaq = faqGroups.filter((g) => g.id === "plans" || g.id === "billing").flatMap((g) => g.items);
  const rows: { label: string; render: (p: (typeof plans)[number]) => ReactNode; group?: string }[] = [
    { group: "Price", label: "Monthly", render: (p) => `${formatINR(p.price.monthly)} / month` },
    { label: "Annual", render: (p) => `${formatINR(p.price.annual)} / year` },
    { label: "Annual saving vs monthly", render: (p) => formatINR(annualSaving(p)) },
    { group: "Limits", label: "Instagram accounts", render: (p) => formatCount(p.limits.instagramAccounts) },
    { label: "Active automations", render: (p) => formatCount(p.limits.activeAutomations) },
    { label: "Successful private replies per billing month", render: (p) => formatCount(p.limits.successfulRepliesPerMonth) },
    { group: "Extras", label: "Data export", render: (p) => (p.extras.dataExport ? yes : dash) },
    { label: "Priority support", render: (p) => (p.extras.prioritySupport ? yes : dash) },
    ...coreFeatures.map((f, i) => ({ group: i === 0 ? "Core features (every plan)" : undefined, label: f, render: () => yes })),
  ];

  return (
    <>
      <PageHero
        eyebrow="Pricing"
        title={<>Simple, <span className="text-gradient">transparent</span> pricing</>}
        description="Choose the plan that fits your Instagram activity. Same features on every plan — only the limits change."
        compact
      />
      <Container className="pb-8">
        <PricingCards headingLevel="h2" />
        <PlanFootnote showLink={false} />
      </Container>

      <section aria-labelledby="compare-title" className="py-20">
        <Container>
          <h2 id="compare-title" className="t-h2 text-center text-ink-950">Compare plans</h2>
          <div className="mx-auto mt-10 max-w-[1000px] overflow-x-auto rounded-[24px] border border-line bg-white">
            <table className="w-full min-w-[640px] border-collapse text-left text-[0.92rem]">
              <caption className="sr-only">Beevo plan comparison</caption>
              <thead>
                <tr className="border-b border-line bg-mist">
                  <th scope="col" className="w-[40%] px-5 py-4 font-semibold text-ink-500">Plan</th>
                  {plans.map((p) => (
                    <th key={p.id} scope="col" className="px-5 py-4 font-display text-[1.05rem] font-bold text-ink-950">{p.name}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {rows.map((r) => (
                  <Fragment key={r.label}>
                    {r.group ? (
                      <tr className="bg-white">
                        <th colSpan={4} scope="colgroup" className="px-5 pb-2 pt-6 text-[0.75rem] font-semibold uppercase tracking-[0.08em] text-violet-700">{r.group}</th>
                      </tr>
                    ) : null}
                    <tr className="border-t border-line/70">
                      <th scope="row" className="px-5 py-3.5 font-medium text-ink-700">{r.label}</th>
                      {plans.map((p) => (
                        <td key={p.id} className="px-5 py-3.5 font-semibold text-ink-950">{r.render(p)}</td>
                      ))}
                    </tr>
                  </Fragment>
                ))}
              </tbody>
            </table>
          </div>
        </Container>
      </section>

      <section aria-labelledby="billing-explained" className="pb-20">
        <Container>
          <div className="mx-auto grid max-w-[1000px] gap-10 lg:grid-cols-[minmax(0,0.85fr)_minmax(0,1.15fr)]">
            <div>
              <h2 id="billing-explained" className="t-h2 text-ink-950">How billing works</h2>
              <ul className="mt-6 grid gap-4 text-[0.95rem] leading-relaxed text-ink-700">
                <li><strong className="text-ink-950">Billing month.</strong> Your reply allowance resets at the start of each billing month, counted from the day your subscription starts — on annual plans too.</li>
                <li><strong className="text-ink-950">What counts.</strong> Only private replies Instagram accepts. Skipped and not-sent results are free.</li>
                <li><strong className="text-ink-950">Reaching a limit.</strong> New replies pause until your allowance resets or you change plan. Nothing is charged automatically for overages.</li>
                <li><strong className="text-ink-950">Cancelling.</strong> Cancel any time; your plan runs until the end of the paid period. Payments are non-refundable. See the <Link href="/cancellation-policy" className="font-semibold text-violet-700 underline decoration-lavender-300 underline-offset-4">Cancellation Policy</Link>.</li>
                <li><strong className="text-ink-950">No free plan or trial.</strong> We’d rather be clear about the price up front.</li>
              </ul>
            </div>
            <div>
              <FaqList items={billingFaq} />
            </div>
          </div>
        </Container>
      </section>
      <ClosingCta />
    </>
  );
}
