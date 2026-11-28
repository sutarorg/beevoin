import Link from "next/link";
import { PageHero } from "@/components/content/PageHero";
import { Container } from "@/components/ui/Container";
import { ContactForm } from "@/components/forms/ContactForm";
import { IconBook, IconLock, IconCard } from "@/components/ui/Icons";
import { pageMetadata } from "@/lib/seo";

export const metadata = pageMetadata({
  title: "Contact Beevo",
  description: "Send Beevo a message about plans, billing, your account, privacy or partnerships. For product questions, the Help Center may answer faster.",
  path: "/contact",
});

const shortcuts = [
  { icon: IconBook, title: "Using Beevo?", text: "Setup, delivery and account questions are answered fastest in the Help Center.", href: "/help", cta: "Visit the Help Center" },
  { icon: IconCard, title: "Plans and billing", text: "Exact limits, annual billing and cancellation are explained on our pricing page.", href: "/pricing", cta: "See pricing" },
  { icon: IconLock, title: "Privacy requests", text: "Choose “Privacy or data request” as the topic to ask about access, correction or deletion.", href: "/privacy-policy", cta: "Read the Privacy Policy" },
];

export default function ContactPage() {
  return (
    <>
      <PageHero eyebrow="Contact" title={<>Talk to <span className="text-gradient">Beevo</span></>} description="Questions about plans, billing, privacy or partnerships? Send us a message and we’ll reply by email." compact />
      <Container className="pb-24">
        <div className="mx-auto grid max-w-[1080px] gap-10 lg:grid-cols-[minmax(0,1.25fr)_minmax(0,0.75fr)]">
          <section aria-labelledby="contact-form-h" className="rounded-[28px] border border-line bg-white p-6 shadow-soft sm:p-9">
            <h2 id="contact-form-h" className="font-display text-[1.35rem] font-bold tracking-[-0.02em] text-ink-950">Send a message</h2>
            <p className="mt-1.5 text-[0.9rem] text-ink-500">All fields are required.</p>
            <div className="mt-7"><ContactForm /></div>
          </section>
          <aside aria-label="Other ways to get answers" className="grid content-start gap-4">
            {shortcuts.map(({ icon: Icon, title, text, href, cta }) => (
              <div key={title} className="rounded-[22px] border border-line bg-mist p-6">
                <span className="grid size-10 place-items-center rounded-xl bg-white text-violet-700 ring-1 ring-line"><Icon className="size-5" /></span>
                <h3 className="mt-4 font-semibold text-ink-950">{title}</h3>
                <p className="mt-1.5 text-[0.9rem] leading-relaxed text-ink-700">{text}</p>
                <Link href={href} className="mt-3 inline-block text-[0.875rem] font-semibold text-violet-700 hover:underline">{cta}</Link>
              </div>
            ))}
          </aside>
        </div>
      </Container>
    </>
  );
}
