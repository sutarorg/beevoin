import { testimonialsApi } from "@/lib/api/admin";
import type { CustomerTestimonial, TestimonialState } from "@/lib/api/admin-contracts";
import { redirectIfUnauthorized } from "@/lib/dashboard/guard";
import { explain } from "@/lib/dashboard/errors";
import { fmtDate, fmtDateTime } from "@/lib/dashboard/format";
import { Badge, Card, CardHeader, ExplainedNotice, type Tone } from "@/components/dashboard/ui";
import { RetryButton } from "@/components/dashboard/RetryButton";
import { ConsentControls, FeedbackForm } from "@/components/dashboard/FeedbackForms";
import { IconStar } from "@/components/ui/Icons";

export const metadata = { title: "Feedback" };

/** Customer-facing wording for moderation states. */
const stateLabel: Record<TestimonialState, { label: string; tone: Tone; help: string }> = {
  pending_review: { label: "In review", tone: "info", help: "A Beevo reviewer will check it. Nothing is published before approval." },
  evidence_required: { label: "Reviewer needs more information", tone: "warning", help: "See the reviewer’s message below. Reply to the email we sent or contact support." },
  consent_required: { label: "Waiting for your permission", tone: "warning", help: "It can’t be reviewed for publication until you give permission." },
  approved: { label: "Approved — not published yet", tone: "success", help: "It may appear on the Beevo website. You can still withdraw permission." },
  rejected: { label: "Not selected", tone: "neutral", help: "It won’t be published. Thank you for sharing it." },
  published: { label: "Published", tone: "success", help: "It’s on the Beevo website. Withdraw permission at any time to take it down." },
  unpublished: { label: "No longer published", tone: "neutral", help: "It has been taken off the website." },
};

export default async function FeedbackPage() {
  const res = await testimonialsApi.mine();
  await redirectIfUnauthorized(res);

  return (
    <div className="grid gap-6">
      <Card aria-labelledby="fb-new">
        <CardHeader
          id="fb-new"
          title="Share feedback"
          icon={<IconStar className="size-4.5" aria-hidden="true" />}
          description="Tell other creators how Beevo has worked for you. A reviewer checks every submission; it’s only published with your permission, exactly as you wrote it."
        />
        <div className="p-5"><FeedbackForm /></div>
      </Card>

      <Card aria-labelledby="fb-mine">
        <CardHeader id="fb-mine" title="Your feedback" description="Its review status and your permission. Withdrawing permission takes published feedback down." />
        <div className="p-5">
          {!res.ok ? (
            <ExplainedNotice error={explain(res)} retry={<RetryButton />} />
          ) : res.data.length === 0 ? (
            <p className="text-[0.9rem] text-ink-500">You haven’t shared any feedback yet.</p>
          ) : (
            <ul className="grid grid-cols-[minmax(0,1fr)] gap-4">
              {res.data.map((t) => <Item key={t.id} t={t} />)}
            </ul>
          )}
        </div>
      </Card>
    </div>
  );
}

function Item({ t }: { t: CustomerTestimonial }) {
  const s = stateLabel[t.state];
  const c = t.consent;
  const consentValid = c.status === "given" && c.coversCurrentContent;
  const canGive = t.state !== "rejected" && !consentValid;
  const canWithdraw = c.status === "given";
  return (
    <li className="rounded-2xl border border-line p-4">
      <div className="flex flex-wrap items-center gap-2">
        <Badge tone={s.tone}>{s.label}</Badge>
        <Badge tone={consentValid ? "success" : c.status === "withdrawn" ? "neutral" : "warning"}>
          {consentValid ? "Permission given" : c.status === "withdrawn" ? "Permission withdrawn" : c.status === "given" ? "Permission needed again" : "Permission not given"}
        </Badge>
        <span className="text-[0.8rem] text-ink-500 sm:ml-auto">{t.source === "admin_recorded" ? "Recorded by Beevo from your message · " : "Sent "}{fmtDate(t.submittedAt)}</span>
      </div>
      <blockquote className="mt-3 whitespace-pre-line text-[0.92rem] leading-relaxed text-ink-950 [overflow-wrap:anywhere]">“{t.text}”</blockquote>
      <p className="mt-1 text-[0.82rem] text-ink-500">— {t.publicName}{t.publicRole ? `, ${t.publicRole}` : ""}{t.portrait.url && t.portrait.rights === "granted" ? " · with your photo" : ""}</p>
      <p className="mt-3 text-[0.84rem] text-ink-700">{s.help}</p>
      {t.source === "admin_recorded" && c.status !== "given" ? (
        <p className="mt-1 text-[0.84rem] text-ink-700">You sent this to Beevo. We’ve copied it exactly; check it, and give permission only if you’re happy for it to be published.</p>
      ) : null}
      {c.status === "given" && !c.coversCurrentContent ? <p className="mt-1 text-[0.84rem] text-ink-700">The details changed after you gave permission, so it’s needed again.</p> : null}
      {t.customerNote ? (
        <div className="mt-3 rounded-xl bg-lavender-50 p-3 text-[0.84rem] text-ink-800 ring-1 ring-inset ring-lavender-200">
          <p className="font-semibold text-ink-950">Message from the reviewer</p>
          <p className="mt-0.5 [overflow-wrap:anywhere]">{t.customerNote}</p>
        </div>
      ) : null}
      <dl className="mt-3 grid gap-1 text-[0.8rem] text-ink-500 sm:grid-cols-2">
        {c.givenAt ? <div><dt className="inline">Permission given: </dt><dd className="inline text-ink-700">{fmtDateTime(c.givenAt)}</dd></div> : null}
        {c.withdrawnAt ? <div><dt className="inline">Withdrawn: </dt><dd className="inline text-ink-700">{fmtDateTime(c.withdrawnAt)}</dd></div> : null}
        {t.publishedAt ? <div><dt className="inline">Published: </dt><dd className="inline text-ink-700">{fmtDateTime(t.publishedAt)}</dd></div> : null}
        {t.materialConnection.declared ? <div><dt className="inline">Received from Beevo: </dt><dd className="inline text-ink-700">{t.materialConnection.received ? t.materialConnection.details ?? "Yes" : "Nothing"}</dd></div> : null}
      </dl>
      <div className="mt-3">
        <ConsentControls id={t.id} canGive={canGive} canWithdraw={canWithdraw} giveLabel={c.status === "withdrawn" ? "Give permission again" : "Review and give permission"} />
      </div>
    </li>
  );
}
