import Link from "next/link";
import { PageHero } from "@/components/content/PageHero";
import { Container } from "@/components/ui/Container";
import { HowItWorks } from "@/components/home/HowItWorks";
import { ClosingCta } from "@/components/home/ClosingCta";
import { IconCheck, IconInfo } from "@/components/ui/Icons";
import { pageMetadata } from "@/lib/seo";

export const metadata = pageMetadata({
  title: "How it works: connect Instagram, create an automation, monitor delivery",
  description:
    "Set up Beevo in three steps: connect an eligible Instagram professional account, create a comment-to-DM automation, then publish and monitor delivery status.",
  path: "/how-it-works",
});

const detail = [
  {
    n: "01",
    title: "Connect Instagram",
    lead: "Approve Beevo on Instagram’s own authorisation screen. No password is shared.",
    points: [
      "Use an Instagram professional account (Business or Creator).",
      "Review the permissions listed by Instagram, then approve them.",
      "Connect up to your plan’s account limit; disconnect at any time.",
    ],
  },
  {
    n: "02",
    title: "Create an automation",
    lead: "Pick one eligible post, choose a trigger, and write your private reply.",
    points: [
      "Select an eligible feed post from your connected account.",
      "Choose keywords, or reply to every eligible comment.",
      "Write one private reply with text and supported links, then save it as a draft.",
    ],
  },
  {
    n: "03",
    title: "Publish & monitor",
    lead: "Publish when ready, and see the result for every matching comment.",
    points: [
      "Publish to start listening for new comments; pause or edit whenever you like.",
      "Each matching comment is recorded as sent, skipped or not sent, with a reason.",
      "Track successful replies against your monthly allowance.",
    ],
  },
];

const flow = [
  "Someone comments on your selected post.",
  "Instagram notifies Beevo about the new comment.",
  "Beevo checks the automation is active and the comment matches.",
  "Beevo checks the comment hasn’t had a private reply and your allowance has room.",
  "Beevo asks Instagram to deliver your private reply.",
  "The result is recorded in your delivery history.",
];

export default function HowItWorksPage() {
  return (
    <>
      <PageHero
        eyebrow="How it works"
        title={<>From comment to <span className="text-gradient">private reply</span></>}
        description="Three steps to set up, and a clear record of what happens to every matching comment."
      />
      <HowItWorks showLink={false} />

      <section aria-labelledby="steps-detail" className="py-20">
        <Container>
          <h2 id="steps-detail" className="t-h2 text-center text-ink-950">Each step in detail</h2>
          <ol className="mx-auto mt-12 grid max-w-[1080px] gap-5 lg:grid-cols-3">
            {detail.map((s) => (
              <li key={s.n} className="flex flex-col rounded-[24px] border border-line bg-white p-7">
                <span className="font-display text-[2.2rem] font-extrabold leading-none text-lavender-300">{s.n}</span>
                <h3 className="t-h3 mt-4 text-ink-950">{s.title}</h3>
                <p className="mt-2 text-[0.95rem] leading-relaxed text-ink-700">{s.lead}</p>
                <ul className="mt-5 grid gap-3 border-t border-line pt-5 text-[0.9rem] leading-relaxed text-ink-700">
                  {s.points.map((p) => (
                    <li key={p} className="flex gap-2.5">
                      <IconCheck className="mt-0.5 size-4 shrink-0 text-violet-700" strokeWidth={2.2} />
                      {p}
                    </li>
                  ))}
                </ul>
              </li>
            ))}
          </ol>
        </Container>
      </section>

      <section aria-labelledby="behind" className="bg-mist py-20">
        <Container>
          <div className="mx-auto grid max-w-[1080px] gap-12 lg:grid-cols-[minmax(0,0.9fr)_minmax(0,1.1fr)]">
            <div>
              <h2 id="behind" className="t-h2 text-ink-950">What happens behind the scenes</h2>
              <p className="t-lead mt-4 text-ink-700">Every new comment on an automated post goes through the same short set of checks.</p>
              <div className="mt-8 rounded-2xl border border-line bg-white p-5 text-[0.9rem] leading-relaxed text-ink-700">
                <p className="flex items-center gap-2 font-semibold text-ink-950"><IconInfo className="size-4 text-violet-700" /> Instagram’s rules</p>
                <ul className="mt-3 grid gap-2">
                  <li>One private reply per comment.</li>
                  <li>Replies must be sent within 7 days of the comment.</li>
                  <li>Non-followers receive the reply in message Requests.</li>
                </ul>
              </div>
            </div>
            <ol className="relative grid gap-3">
              {flow.map((f, i) => (
                <li key={f} className="relative flex items-center gap-4 rounded-2xl border border-line bg-white px-5 py-4">
                  <span className="grid size-8 shrink-0 place-items-center rounded-full bg-lavender-100 font-display text-[0.85rem] font-bold text-violet-700">{i + 1}</span>
                  <span className="text-[0.95rem] text-ink-800">{f}</span>
                </li>
              ))}
            </ol>
          </div>
          <p className="mx-auto mt-12 max-w-[1080px] text-[0.95rem] text-ink-700">
            Want the full picture? Read{" "}
            <Link href="/resources/how-comment-to-dm-works" className="font-semibold text-violet-700 underline decoration-lavender-300 underline-offset-4">how comment-to-DM automation works</Link>{" "}
            and the <Link href="/resources/instagram-account-eligibility" className="font-semibold text-violet-700 underline decoration-lavender-300 underline-offset-4">eligibility checklist</Link>.
          </p>
        </Container>
      </section>
      <ClosingCta />
    </>
  );
}
