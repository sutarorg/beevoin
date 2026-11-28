import Link from "next/link";
import { PageHero } from "@/components/content/PageHero";
import { Container } from "@/components/ui/Container";
import { HelpForm } from "@/components/forms/HelpForm";
import { FaqList } from "@/components/content/FaqList";
import { IconArrowRight } from "@/components/ui/Icons";
import { listArticles } from "@/lib/content";
import { faqGroups } from "@/content/faq";
import { pageMetadata } from "@/lib/seo";

export const metadata = pageMetadata({
  title: "Help Center: setup, delivery, billing and account support",
  description: "Get help with Beevo: connecting Instagram, creating automations, understanding delivery statuses, plans and billing. Submit a support request.",
  path: "/help",
});

const topics = [
  { title: "Getting connected", faq: "eligibility", guide: "instagram-account-eligibility" },
  { title: "Permissions & security", faq: "permissions", guide: "how-comment-to-dm-works" },
  { title: "Triggers & replies", faq: "triggers", guide: "choosing-comment-keywords" },
  { title: "Delivery problems", faq: "replies", guide: "understanding-delivery-status" },
];

export default function HelpPage() {
  const guides = listArticles("resources");
  const common = ["eligibility", "replies", "plans"].map((id) => faqGroups.find((g) => g.id === id)!.items[0]).concat(faqGroups.find((g) => g.id === "replies")!.items[3]);
  return (
    <>
      <PageHero eyebrow="Help Center" title={<>How can we <span className="text-gradient">help?</span></>} description="Find answers about setup, delivery, billing and your account — or send us a request." compact />
      <Container className="pb-8">
        <ul className="mx-auto grid max-w-[1080px] gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {topics.map((t) => {
            const guide = guides.find((g) => g.slug === t.guide);
            const group = faqGroups.find((g) => g.id === t.faq)!;
            return (
              <li key={t.title} className="flex flex-col rounded-[22px] border border-line bg-white p-6">
                <h2 className="font-display text-[1.05rem] font-bold text-ink-950">{t.title}</h2>
                <ul className="mt-3 grid gap-1.5 text-[0.875rem] text-ink-700">
                  {group.items.slice(0, 3).map((i) => <li key={i.q} className="leading-snug">{i.q}</li>)}
                </ul>
                <div className="mt-auto grid gap-1.5 pt-5 text-[0.85rem] font-semibold">
                  <Link href={`/faq#${t.faq}`} className="text-violet-700 hover:underline">All answers in the FAQ</Link>
                  {guide ? <Link href={`/resources/${guide.slug}`} className="text-violet-700 hover:underline">Guide: {guide.title}</Link> : null}
                </div>
              </li>
            );
          })}
        </ul>
      </Container>

      <section aria-labelledby="common-h" className="py-16">
        <Container>
          <div className="mx-auto grid max-w-[1080px] gap-10 lg:grid-cols-[minmax(0,0.8fr)_minmax(0,1.2fr)]">
            <div>
              <h2 id="common-h" className="t-h2 text-ink-950">Common questions</h2>
              <p className="mt-3 text-ink-700">Quick answers to what people ask most.</p>
              <h3 className="mt-8 font-semibold text-ink-950">Guides</h3>
              <ul className="mt-3 grid gap-2">
                {guides.map((g) => (
                  <li key={g.slug}>
                    <Link href={`/resources/${g.slug}`} className="group flex items-center justify-between gap-3 rounded-xl px-3 py-2 text-[0.9rem] text-ink-800 hover:bg-lavender-50">
                      {g.title}
                      <IconArrowRight className="size-4 shrink-0 text-violet-700 transition-transform group-hover:translate-x-0.5" />
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
            <FaqList items={common} />
          </div>
        </Container>
      </section>

      <section aria-labelledby="request-h" className="bg-mist py-20">
        <Container>
          <div className="mx-auto max-w-[760px]">
            <h2 id="request-h" className="t-h2 text-ink-950">Submit a support request</h2>
            <p className="mt-3 text-ink-700">Tell us what happened and we’ll reply by email. We will never ask for your Instagram password.</p>
            <div className="mt-8 rounded-[28px] border border-line bg-white p-6 shadow-soft sm:p-9"><HelpForm /></div>
          </div>
        </Container>
      </section>
    </>
  );
}
