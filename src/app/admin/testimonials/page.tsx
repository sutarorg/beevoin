import Link from "next/link";
import { Suspense } from "react";
import { adminApi } from "@/lib/api/admin";
import type { Testimonial, TestimonialAction, TestimonialQuery, TestimonialState, TestimonialSummary } from "@/lib/api/admin-contracts";
import { requireAdmin } from "@/lib/auth/admin";
import { explain } from "@/lib/dashboard/errors";
import { fmtDate, fmtDateTime } from "@/lib/dashboard/format";
import { subscriptionStatus } from "@/lib/dashboard/labels";
import { allowedActions, evidenceKind, testimonialState } from "@/lib/admin/labels";
import { planName } from "@/lib/admin/format";
import { idOf, isFiltered, one, pageOf, pick, text, withParams, type SP } from "@/lib/admin/query";
import { Badge, Card, EmptyState, ErrorState, ExplainedNotice, PageHeader, primaryBtn, secondaryBtn } from "@/components/dashboard/ui";
import { RetryButton } from "@/components/dashboard/RetryButton";
import { AdminToolbar } from "@/components/admin/AdminToolbar";
import { DataTable, type Column } from "@/components/admin/DataTable";
import { Pager } from "@/components/admin/Pager";
import { CustomerCell, SplitView } from "@/components/admin/bits";
import { EvidenceForm, IntakeForm, TestimonialActions } from "@/components/admin/TestimonialForms";
import { IconCheck, IconClose, IconExternal, IconStar } from "@/components/ui/Icons";
import { cn } from "@/lib/cn";

export const metadata = { title: "Testimonials" };

const PAGE_SIZE = 25;
const STATES = Object.keys(testimonialState) as TestimonialState[];
const consentLabel = { given: { label: "Consent given", tone: "success" }, withdrawn: { label: "Consent withdrawn", tone: "danger" }, missing: { label: "No consent", tone: "warning" } } as const;

export default async function TestimonialsPage({ searchParams }: PageProps<"/admin/testimonials">) {
  const gate = await requireAdmin();
  if (!gate.ok) return null;
  const sp = (await searchParams) as SP;
  const query: TestimonialQuery = { q: text(sp, "q"), state: pick(sp, "state", STATES), page: pageOf(sp), pageSize: PAGE_SIZE };
  const selectedId = idOf(sp, "id");
  const intake = one(sp, "new") === "1" && !selectedId;
  const [res, detail] = await Promise.all([adminApi.testimonials(query), selectedId ? adminApi.testimonial(selectedId) : Promise.resolve(null)]);
  const filtered = isFiltered(sp, ["q", "state"]);

  const columns: Column<TestimonialSummary>[] = [
    {
      key: "excerpt",
      header: "Testimonial",
      mobile: "primary",
      cell: (t) => (
        <div className="min-w-0 max-w-[420px]">
          <Link href={withParams("/admin/testimonials", sp, { id: t.id, new: null })} scroll={false} className="line-clamp-2 font-medium text-ink-950 hover:text-violet-800">“{t.excerpt}”</Link>
          <p className="mt-0.5 text-[0.78rem] text-ink-500">As {t.publicName}</p>
        </div>
      ),
    },
    { key: "customer", header: "Customer", cell: (t) => <CustomerCell c={t.customer} /> },
    { key: "state", header: "State", mobile: "badge", cell: (t) => <Badge tone={testimonialState[t.state].tone}>{testimonialState[t.state].label}</Badge> },
    { key: "consent", header: "Consent", cell: (t) => <Badge tone={consentLabel[t.consent].tone}>{consentLabel[t.consent].label}</Badge> },
    { key: "evidence", header: "Evidence", cell: (t) => (t.evidenceCount === 0 ? <span className="font-semibold text-[#7a5200]">None</span> : <span>{t.evidenceCount} item{t.evidenceCount === 1 ? "" : "s"}</span>) },
    { key: "submitted", header: "Submitted", cell: (t) => <span className="whitespace-nowrap">{fmtDate(t.submittedAt)}</span> },
    { key: "updated", header: "Updated", cell: (t) => <span className="whitespace-nowrap">{fmtDateTime(t.updatedAt)}</span> },
  ];

  const list = !res.ok ? (
    <ErrorState error={explain(res)} retry={<RetryButton />} />
  ) : res.data.items.length === 0 ? (
    <Card>
      {filtered ? (
        <EmptyState title="No testimonials match" icon={<IconStar className="size-5" />} actions={<Link href="/admin/testimonials" className={secondaryBtn}>Clear search and filters</Link>} />
      ) : (
        <EmptyState title="No testimonials yet" icon={<IconStar className="size-5" />}>
          <p>Customers can share feedback from Settings → Feedback in their dashboard. You can also record feedback a customer sent by email, with the original attached.</p>
        </EmptyState>
      )}
    </Card>
  ) : (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-4">
      <p className="sr-only" aria-live="polite">{res.data.total} testimonials found</p>
      <DataTable caption="Testimonials" rows={res.data.items} columns={columns} rowKey={(t) => t.id} minWidth={1060} selected={selectedId} rowLink={(t) => ({ href: withParams("/admin/testimonials", sp, { id: t.id, new: null }), label: "Review" })} />
      <Pager page={res.data.page} pageSize={res.data.pageSize} total={res.data.total} base="/admin/testimonials" sp={sp} noun={["testimonial", "testimonials"]} />
    </div>
  );

  const closeHref = withParams("/admin/testimonials", sp, { id: null, new: null });
  const panel = intake ? (
    <Card as="section" aria-labelledby="intake-title" className="p-5">
      <PanelHead id="intake-title" eyebrow="New record" title="Record received feedback" closeHref={closeHref} />
      <div className="mt-4"><IntakeForm defaultCustomerId={idOf(sp, "customerId")} /></div>
    </Card>
  ) : !selectedId ? null : !detail || !detail.ok ? (
    <Card className="p-5">
      <PanelHead title="Testimonial" closeHref={closeHref} />
      {detail && !detail.ok ? <ExplainedNotice error={explain(detail)} className="mt-3" /> : null}
    </Card>
  ) : (
    <Review t={detail.data} closeHref={closeHref} />
  );

  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-5">
      <PageHeader
        title="Testimonials"
        description="Moderate genuine customer feedback. Nothing is published without evidence, the customer’s express consent, a material-connection declaration and approval. Customer wording is never edited."
        actions={<Link href={withParams("/admin/testimonials", sp, { new: 1, id: null })} scroll={false} className={primaryBtn}>Record received feedback</Link>}
      />
      <Suspense fallback={<div className="h-24" />}>
        <AdminToolbar searchLabel="Search testimonials" placeholder="Search by customer, email, public name or text" filters={[{ key: "state", label: "State", options: STATES.map((s) => ({ value: s, label: testimonialState[s].label })) }]} />
      </Suspense>
      <SplitView list={list} panel={panel} />
    </div>
  );
}

function PanelHead({ id, eyebrow, title, closeHref }: { id?: string; eyebrow?: string; title: string; closeHref: string }) {
  return (
    <div className="flex items-start justify-between gap-2">
      <div className="min-w-0">
        {eyebrow ? <p className="text-[0.72rem] font-semibold uppercase tracking-[0.07em] text-ink-500">{eyebrow}</p> : null}
        <h2 id={id} className="font-display text-[1.08rem] font-bold tracking-[-0.015em] text-ink-950">{title}</h2>
      </div>
      <Link href={closeHref} scroll={false} aria-label="Close panel" className="grid size-9 shrink-0 place-items-center rounded-lg text-ink-700 hover:bg-lavender-50"><IconClose className="size-4" /></Link>
    </div>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="border-t border-line pt-4">
      <h3 className="text-[0.85rem] font-semibold text-ink-950">{title}</h3>
      <div className="mt-2">{children}</div>
    </section>
  );
}

function Review({ t, closeHref }: { t: Testimonial; closeHref: string }) {
  const failing = t.publishChecks.filter((c) => !c.ok);
  const blocked: Partial<Record<TestimonialAction, string>> = {};
  if (failing.length) blocked.publish = failing.map((c) => c.label.toLowerCase()).join(", ");
  if (t.evidence.length === 0) blocked.approve = "add at least one evidence item first — approval confirms the evidence is genuine";
  const c = t.consent;
  return (
    <Card as="section" aria-labelledby="t-title" className="grid gap-4 p-5">
      <div>
        <PanelHead id="t-title" eyebrow={t.source === "admin_recorded" ? "Recorded by Beevo from received feedback" : "Submitted by the customer"} title={`Testimonial from ${t.publicName}`} closeHref={closeHref} />
        <div className="mt-2 flex flex-wrap gap-1.5">
          <Badge tone={testimonialState[t.state].tone}>{testimonialState[t.state].label}</Badge>
          <Badge tone={consentLabel[c.status].tone}>{consentLabel[c.status].label}</Badge>
        </div>
      </div>

      <figure className="rounded-xl border border-line bg-mist p-4">
        <blockquote className="whitespace-pre-line text-[0.95rem] leading-relaxed text-ink-950 [overflow-wrap:anywhere]">“{t.text}”</blockquote>
        <figcaption className="mt-3 flex items-center gap-3 text-[0.85rem]">
          {t.portrait.url && t.portrait.rights === "granted" ? (
            // eslint-disable-next-line @next/next/no-img-element -- short-lived signed URL from private storage
            <img src={t.portrait.url} alt={`Photo of ${t.publicName}, supplied by the customer`} className="size-10 rounded-full object-cover" />
          ) : null}
          <span>
            <span className="font-semibold text-ink-950">{t.publicName}</span>
            {t.publicRole ? <span className="block text-ink-500">{t.publicRole}</span> : null}
          </span>
        </figcaption>
        <p className="mt-3 text-[0.75rem] text-ink-500">{`Customer wording is read-only and is never edited by admins. Record revision ${t.version} (increases with every moderation change).`}</p>
      </figure>

      <Section title="Publication requirements">
        <ul className="grid gap-1.5 text-[0.85rem]">
          {t.publishChecks.map((p) => (
            <li key={p.key} className="flex items-start gap-2">
              <span aria-hidden="true" className={cn("mt-0.5 grid size-4 shrink-0 place-items-center rounded-full", p.ok ? "bg-mint-50 text-mint-700" : "bg-coral-50 text-coral-600")}>
                {p.ok ? <IconCheck className="size-3" strokeWidth={3} /> : <IconClose className="size-3" />}
              </span>
              <span className={p.ok ? "text-ink-800" : "font-medium text-ink-950"}>
                <span className="sr-only">{p.ok ? "Met: " : "Not met: "}</span>
                {p.label}
              </span>
            </li>
          ))}
        </ul>
        <p className="mt-2 text-[0.75rem] text-ink-500">Checked by the backend, which enforces them again when you publish.</p>
      </Section>

      <Section title="Moderation">
        <TestimonialActions id={t.id} version={t.version} actions={allowedActions[t.state]} blocked={blocked} />
      </Section>

      <Section title="Customer">
        <CustomerCell c={t.customer} />
        <p className="mt-1 text-[0.8rem] text-ink-500">
          {planName(t.customer.plan)}
          {t.customer.subscriptionStatus ? ` · ${subscriptionStatus[t.customer.subscriptionStatus].label}` : ""} · customer since {fmtDate(t.customer.customerSince)}
        </p>
      </Section>

      <Section title="Consent">
        <dl className="grid gap-1 text-[0.84rem]">
          <Row k="Status">{consentLabel[c.status].label}</Row>
          <Row k="Wording version">{c.version ?? "—"}</Row>
          <Row k="Given">{fmtDateTime(c.givenAt)}</Row>
          {c.withdrawnAt ? <Row k="Withdrawn">{fmtDateTime(c.withdrawnAt)}</Row> : null}
          <Row k="Covers current text">{c.status === "given" ? (c.coversCurrentContent ? "Yes" : "No — content changed after consent") : "—"}</Row>
          <Row k="Material connection">
            {!t.materialConnection.declared ? "Not declared yet" : t.materialConnection.received ? `Received something: ${t.materialConnection.details ?? "details missing"}` : "Declared nothing received"}
          </Row>
          <Row k="Portrait">{!t.portrait.url ? "No photo" : t.portrait.rights === "granted" ? `Rights granted ${fmtDate(t.portrait.rightsGrantedAt)}` : t.portrait.rights === "withdrawn" ? "Rights withdrawn — photo won’t be shown" : "Rights not granted — photo won’t be shown"}</Row>
        </dl>
      </Section>

      <Section title={`Evidence (${t.evidence.length})`}>
        {t.evidence.length === 0 ? (
          <p className="text-[0.85rem] font-medium text-[#7a5200]">No evidence yet. Add proof that this comes from a genuine customer experience.</p>
        ) : (
          <ul className="grid gap-2">
            {t.evidence.map((e) => (
              <li key={e.id} className="rounded-lg border border-line p-3 text-[0.84rem]">
                <p className="font-semibold text-ink-950">{evidenceKind[e.kind]}</p>
                <p className="text-ink-800 [overflow-wrap:anywhere]">{e.description}</p>
                <p className="mt-1 text-[0.75rem] text-ink-500">Added by {e.addedBy} · {fmtDateTime(e.addedAt)}</p>
                {e.fileUrl && e.fileUrl.startsWith("https://") ? (
                  <a href={e.fileUrl} target="_blank" rel="noopener noreferrer" className="mt-1 inline-flex items-center gap-1 text-[0.8rem] font-semibold text-violet-700 hover:underline">
                    Open {e.fileName ?? "file"} <IconExternal className="size-3.5" /><span className="sr-only">(opens in a new tab; link expires shortly)</span>
                  </a>
                ) : null}
              </li>
            ))}
          </ul>
        )}
        <details className="mt-3 rounded-xl border border-line">
          <summary className="flex min-h-11 cursor-pointer items-center px-3 text-[0.85rem] font-semibold text-violet-700">Add evidence</summary>
          <div className="border-t border-line p-3"><EvidenceForm id={t.id} version={t.version} /></div>
        </details>
      </Section>

      <Section title="Review">
        <dl className="grid gap-1 text-[0.84rem]">
          <Row k="Reviewer">{t.review.reviewer ?? "Not reviewed"}</Row>
          <Row k="Reviewed">{fmtDateTime(t.review.reviewedAt)}</Row>
          <Row k="Notes">{t.review.notes ?? "—"}</Row>
          <Row k="Published">{fmtDateTime(t.publishedAt, "Not published")}</Row>
          <Row k="Submitted">{fmtDateTime(t.submittedAt)}</Row>
        </dl>
      </Section>

      <Section title="History">
        {t.history.length === 0 ? (
          <p className="text-[0.85rem] text-ink-500">No history.</p>
        ) : (
          <ol className="grid gap-2 text-[0.82rem]">
            {t.history.map((h, i) => (
              <li key={i}>
                <p><span className="font-semibold text-ink-950">{h.action}</span> <span className="text-ink-500">· {h.actor} · {fmtDateTime(h.at)}</span></p>
                {h.note ? <p className="text-ink-700 [overflow-wrap:anywhere]">{h.note}</p> : null}
              </li>
            ))}
          </ol>
        )}
      </Section>
    </Card>
  );
}

function Row({ k, children }: { k: string; children: React.ReactNode }) {
  return (
    <div className="grid grid-cols-[minmax(0,8.5rem)_minmax(0,1fr)] gap-2">
      <dt className="text-ink-500">{k}</dt>
      <dd className="text-ink-900 [overflow-wrap:anywhere]">{children}</dd>
    </div>
  );
}
