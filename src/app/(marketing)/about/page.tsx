import { PageHero } from "@/components/content/PageHero";
import { Container } from "@/components/ui/Container";
import { ClosingCta } from "@/components/home/ClosingCta";
import { IconShield, IconReply, IconGauge, IconLock } from "@/components/ui/Icons";
import { pageMetadata } from "@/lib/seo";

export const metadata = pageMetadata({
  title: "About Beevo: focused Instagram comment-to-DM automation",
  description:
    "Why Beevo exists, what it does, and the principles behind it: official Instagram connection, one private reply per comment, and clear plans for India.",
  path: "/about",
});

const principles = [
  { icon: IconShield, title: "Official connection only", text: "Beevo connects through Instagram’s official platform and authorisation screen. We never ask for your password." },
  { icon: IconReply, title: "Respect the commenter", text: "One private reply to someone who asked. No follow-up sequences, no broadcasts, no cold messages." },
  { icon: IconGauge, title: "Honest limits", text: "Plans show exactly how many accounts, automations and successful replies you get. Delivery is never promised." },
  { icon: IconLock, title: "Collect less", text: "We process only what’s needed to send and record private replies, and we don’t sell data or scrape followers." },
];

export default function AboutPage() {
  return (
    <>
      <PageHero
        eyebrow="About"
        title={<>A small tool for a <span className="text-gradient">common moment</span></>}
        description="Someone comments on your post because they want something. Beevo makes sure they hear back — privately, promptly and once."
      />
      <Container size="narrow" className="pb-16">
        <div className="prose-beevo">
          <h2>Why Beevo exists</h2>
          <p>
            On Instagram, comments are often requests: for a link, a price, a timetable or a free resource. Answering each one by hand takes time,
            and replies that arrive hours later can miss the moment. Many tools that promise to help do far more than most people need — or work
            outside Instagram’s rules.
          </p>
          <p>
            Beevo takes a narrower approach. It does one thing: when someone comments on a post you’ve selected, it sends them the one private reply
            you configured, using Instagram’s official private reply feature, and shows you whether it was delivered.
          </p>
          <h2>Built for India</h2>
          <p>
            Beevo is designed for creators, coaches, educators and growing businesses in India. Prices are in rupees, plans are simple, and there are no
            hidden charges. There’s no free plan or trial — just clear pricing from the start.
          </p>
        </div>
      </Container>
      <section aria-labelledby="principles" className="bg-mist py-20">
        <Container>
          <h2 id="principles" className="t-h2 text-center text-ink-950">What we hold ourselves to</h2>
          <ul className="mx-auto mt-12 grid max-w-[1080px] gap-5 sm:grid-cols-2">
            {principles.map(({ icon: Icon, title, text }) => (
              <li key={title} className="rounded-[24px] border border-line bg-white p-7">
                <span className="grid size-11 place-items-center rounded-2xl bg-lavender-100 text-violet-700"><Icon className="size-5" /></span>
                <h3 className="t-h3 mt-5 text-ink-950">{title}</h3>
                <p className="mt-2 text-[0.95rem] leading-relaxed text-ink-700">{text}</p>
              </li>
            ))}
          </ul>
        </Container>
      </section>
      <ClosingCta />
    </>
  );
}
