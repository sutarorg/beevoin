import Link from "next/link";
import { PageHero } from "@/components/content/PageHero";
import { Container } from "@/components/ui/Container";
import { FaqList } from "@/components/content/FaqList";
import { JsonLd } from "@/components/content/JsonLd";
import { faqGroups } from "@/content/faq";
import { pageMetadata } from "@/lib/seo";

export const metadata = pageMetadata({
  title: "FAQ: eligibility, permissions, reply rules, plans and billing",
  description:
    "Detailed answers about Beevo: eligible Instagram accounts, permissions and security, supported media, keywords, Instagram's private reply rules, plan limits and billing.",
  path: "/faq",
});

const stripMd = (s: string) => s.replace(/\*\*/g, "").replace(/\[([^\]]+)\]\([^)]+\)/g, "$1");

export default function FaqPage() {
  return (
    <>
      <JsonLd
        data={{
          "@context": "https://schema.org",
          "@type": "FAQPage",
          mainEntity: faqGroups.flatMap((g) =>
            g.items.map((i) => ({ "@type": "Question", name: i.q, acceptedAnswer: { "@type": "Answer", text: stripMd(i.a) } })),
          ),
        }}
      />
      <PageHero
        eyebrow="FAQ"
        title={<>Questions, <span className="text-gradient">answered plainly</span></>}
        description="Everything about eligibility, permissions, reply rules, limits and billing — including what Beevo doesn't do."
      />
      <Container className="pb-24">
        <div className="grid gap-10 lg:grid-cols-[220px_minmax(0,1fr)] lg:gap-14">
          <nav aria-label="FAQ topics" className="lg:sticky lg:top-24 lg:self-start">
            <p className="t-eyebrow text-ink-500">Topics</p>
            <ul className="mt-4 flex gap-2 overflow-x-auto pb-2 no-scrollbar lg:grid lg:gap-1 lg:overflow-visible">
              {faqGroups.map((g) => (
                <li key={g.id} className="shrink-0">
                  <a href={`#${g.id}`} className="block whitespace-nowrap rounded-full bg-white px-3.5 py-2 text-[0.875rem] font-medium text-ink-700 ring-1 ring-line hover:text-ink-950 lg:rounded-xl lg:bg-transparent lg:ring-0 lg:hover:bg-lavender-50">
                    {g.title}
                  </a>
                </li>
              ))}
            </ul>
          </nav>
          <div className="grid gap-12">
            {faqGroups.map((g) => (
              <section key={g.id} id={g.id} aria-labelledby={`${g.id}-h`}>
                <h2 id={`${g.id}-h`} className="font-display text-[1.4rem] font-bold tracking-[-0.02em] text-ink-950">{g.title}</h2>
                <div className="mt-5">
                  <FaqList items={g.items} />
                </div>
              </section>
            ))}
            <p className="text-[0.95rem] text-ink-700">
              Still have a question? Visit the <Link href="/help" className="font-semibold text-violet-700 underline decoration-lavender-300 underline-offset-4">Help Center</Link> or{" "}
              <Link href="/contact" className="font-semibold text-violet-700 underline decoration-lavender-300 underline-offset-4">contact us</Link>.
            </p>
          </div>
        </div>
      </Container>
    </>
  );
}
