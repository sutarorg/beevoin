import Link from "next/link";
import { PageHero } from "@/components/content/PageHero";
import { Container } from "@/components/ui/Container";
import { apiRequest } from "@/lib/api/client";
import { fmtDateTime } from "@/lib/dashboard/format";
import { pageMetadata } from "@/lib/seo";

export const metadata = pageMetadata({
  title: "Instagram data deletion status",
  description: "Check the status of a data deletion request you made from Instagram for Beevo.",
  path: "/data-deletion",
  noIndex: true,
});

const CODE = /^[A-Za-z0-9_-]{8,40}$/;
type Status = { confirmationCode: string; status: "completed"; completedAt: string };

/**
 * Status URL returned to Meta by the data deletion callback (B-008). Shows only what the backend recorded for the
 * confirmation code — never account details.
 */
export default async function DataDeletionPage({ searchParams }: PageProps<"/data-deletion">) {
  const raw = (await searchParams).code;
  const code = typeof raw === "string" && CODE.test(raw) ? raw : null;
  const res = code ? await apiRequest<Status>(`/v1/webhooks/meta/data-deletion/${encodeURIComponent(code)}`, { method: "GET" }) : null;

  let title: string;
  let body: React.ReactNode;
  if (!code) {
    title = "Open the link from Instagram";
    body = <p>Open this page from the link Instagram showed when you removed Beevo and asked for your data to be deleted. The link contains your confirmation code.</p>;
  } else if (res?.ok) {
    title = "Deletion completed";
    body = (
      <>
        <p>Beevo deleted the Instagram data for this request on <strong>{fmtDateTime(res.data.completedAt)}</strong>: the access token, profile details, post list and commenter names and comment text. Automations for that account were stopped.</p>
        <p className="mt-3">Billing records we must keep by law are not affected. To close your Beevo account as well, sign in and use Settings, or <Link href="/contact" className="font-semibold text-violet-700 hover:underline">contact us</Link>.</p>
      </>
    );
  } else if (res && res.code === "not_found") {
    title = "We couldn’t find that request";
    body = <p>No deletion request matches this confirmation code. Check that you opened the full link from Instagram. If it still doesn’t work, <Link href="/contact" className="font-semibold text-violet-700 hover:underline">contact us</Link> with the code.</p>;
  } else {
    title = "Status unavailable right now";
    body = <p>Beevo couldn’t check this request just now. Please try again in a few minutes. Your request was not affected.</p>;
  }

  return (
    <>
      <PageHero eyebrow="Privacy" title="Instagram data deletion" description="Status of a deletion request made from Instagram’s settings." compact />
      <Container className="pb-24">
        <section aria-labelledby="dd-status" aria-live="polite" className="mx-auto max-w-[720px] rounded-[28px] border border-line bg-white p-6 shadow-soft sm:p-9">
          <h2 id="dd-status" className="font-display text-[1.35rem] font-bold tracking-[-0.02em] text-ink-950">{title}</h2>
          {code ? <p className="mt-1.5 text-[0.85rem] text-ink-500">Confirmation code: <code className="font-mono text-ink-900">{code}</code></p> : null}
          <div className="mt-4 text-[0.95rem] leading-relaxed text-ink-700">{body}</div>
        </section>
      </Container>
    </>
  );
}
