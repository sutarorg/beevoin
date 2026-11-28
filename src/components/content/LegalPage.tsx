import Link from "next/link";
import { Container } from "@/components/ui/Container";
import { Markdown, extractToc } from "@/components/content/Markdown";
import { IconInfo } from "@/components/ui/Icons";
import { legalDocs, type LegalDoc } from "@/content/legal";
import { formatDate } from "@/lib/content";
import { site } from "@/lib/site";

export function LegalPage({ doc }: { doc: LegalDoc }) {
  const toc = extractToc(doc.body).filter((t) => t.level === 2);
  const pendingOperator = !site.legalEntityName || !site.registeredAddress;
  return (
    <>
      <header className="relative -mt-16 overflow-hidden pt-16">
        <div aria-hidden="true" className="pointer-events-none absolute inset-0 -z-10 bg-[radial-gradient(70%_90%_at_50%_0%,#f1ecff,rgba(255,255,255,0)_75%)]" />
        <Container className="pb-10 pt-12 sm:pt-16">
          <div className="mx-auto max-w-[1100px]">
            <p className="t-eyebrow text-violet-700">Legal</p>
            <h1 className="t-h1 mt-3 text-ink-950">{doc.title}</h1>
            <p className="mt-4 text-[0.9rem] text-ink-500">
              Last updated <time dateTime={doc.updatedAt}>{formatDate(doc.updatedAt)}</time>
            </p>
          </div>
        </Container>
      </header>
      <Container className="pb-24">
        <div className="mx-auto grid max-w-[1100px] gap-10 lg:grid-cols-[230px_minmax(0,1fr)] lg:gap-14">
          <aside className="lg:sticky lg:top-24 lg:self-start">
            <nav aria-label="Legal documents">
              <p className="t-eyebrow text-ink-500">Policies</p>
              <ul className="no-scrollbar -mx-5 mt-3 flex gap-2 overflow-x-auto px-5 pb-1 lg:mx-0 lg:grid lg:gap-1 lg:overflow-visible lg:px-0">
                {legalDocs.map((d) => (
                  <li key={d.slug} className="shrink-0">
                    <Link
                      href={`/${d.slug}`}
                      aria-current={d.slug === doc.slug ? "page" : undefined}
                      className="block whitespace-nowrap rounded-full px-3.5 py-2 text-[0.875rem] text-ink-700 ring-1 ring-line lg:rounded-xl lg:px-3 lg:text-[0.9rem] lg:ring-0 hover:bg-lavender-50 hover:text-ink-950 aria-[current=page]:bg-lavender-50 aria-[current=page]:font-semibold aria-[current=page]:text-violet-800 aria-[current=page]:ring-lavender-300"
                    >
                      {d.title}
                    </Link>
                  </li>
                ))}
              </ul>
            </nav>
            {toc.length > 2 ? (
              <nav aria-label="On this page" className="mt-8 hidden lg:block">
                <p className="t-eyebrow text-ink-500">On this page</p>
                <ul className="mt-3 grid gap-1.5 border-l border-line">
                  {toc.map((t) => (
                    <li key={t.id}>
                      <a href={`#${t.id}`} className="-ml-px block border-l-2 border-transparent py-0.5 pl-3.5 text-[0.8125rem] leading-snug text-ink-500 hover:border-violet-600 hover:text-ink-950">{t.text}</a>
                    </li>
                  ))}
                </ul>
              </nav>
            ) : null}
          </aside>
          <div className="min-w-0">
            {pendingOperator ? (
              <div role="note" className="mb-8 flex max-w-[68ch] items-start gap-3 rounded-2xl border border-honey-400/60 bg-[#fff8e6] p-4 text-[0.875rem] leading-relaxed text-[#6b4a00]">
                <IconInfo className="mt-0.5 size-4 shrink-0" />
                <p>
                  <strong>Pre-launch notice:</strong> the operator’s registered legal name, address and grievance contact will be added to this
                  page before Beevo launches. Until then, please use the <Link href="/contact" className="font-semibold underline">contact form</Link>.
                </p>
              </div>
            ) : null}
            <section aria-label="Summary" className="mb-10 max-w-[68ch] rounded-[22px] border border-line bg-mist p-6">
              <h2 className="font-display text-[1.05rem] font-bold text-ink-950">In short</h2>
              <ul className="mt-3 grid gap-2 text-[0.92rem] leading-relaxed text-ink-700">
                {doc.summary.map((s) => (
                  <li key={s} className="flex gap-2.5"><span aria-hidden="true" className="mt-2 size-1.5 shrink-0 rounded-full bg-violet-600" />{s}</li>
                ))}
              </ul>
              <p className="mt-3 text-[0.8125rem] text-ink-500">This summary is for convenience. The full text below applies.</p>
            </section>
            <Markdown source={doc.body} />
          </div>
        </div>
      </Container>
    </>
  );
}
