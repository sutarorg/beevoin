import Link from "next/link";
import { Container } from "@/components/ui/Container";
import { Markdown, extractToc, readingMinutes } from "@/components/content/Markdown";
import { JsonLd } from "@/components/content/JsonLd";
import { ButtonLink } from "@/components/ui/Button";
import { IconArrowRight } from "@/components/ui/Icons";
import type { Article } from "@/content/types";
import { formatDate, resolveRelated, type Collection } from "@/lib/content";
import { site } from "@/lib/site";

export function ArticleLayout({ article, collection }: { article: Article; collection: Collection }) {
  const toc = extractToc(article.body).filter((t) => t.level === 2);
  const related = resolveRelated(collection, article);
  const sectionLabel = collection === "resources" ? "Guides" : "Blog";
  const url = `${site.url}/${collection}/${article.slug}`;

  return (
    <article>
      {article.status === "published" ? (
        <JsonLd
          data={{
            "@context": "https://schema.org",
            "@type": collection === "blog" ? "BlogPosting" : "Article",
            headline: article.title,
            description: article.description,
            datePublished: article.publishedAt,
            dateModified: article.updatedAt ?? article.publishedAt,
            author: { "@type": "Organization", name: site.name },
            publisher: { "@type": "Organization", name: site.name },
            mainEntityOfPage: url,
            inLanguage: "en-IN",
          }}
        />
      ) : null}
      <header className="relative -mt-16 overflow-hidden pt-16">
        <div aria-hidden="true" className="pointer-events-none absolute inset-0 -z-10 bg-[radial-gradient(70%_90%_at_50%_0%,#f1ecff,rgba(255,255,255,0)_75%)]" />
        <Container className="pb-10 pt-12 sm:pt-16">
          <div className="mx-auto max-w-[1100px] lg:grid lg:grid-cols-[220px_minmax(0,1fr)] lg:gap-14">
          <div className="max-w-[760px] lg:col-start-2">
          {article.status === "draft" ? (
            <p className="mb-6 rounded-xl border border-dashed border-[#e0b34a] bg-[#fff8e6] px-4 py-3 text-sm font-medium text-[#7a5200]">
              Draft preview — visible only in local development. Not indexed and not published.
            </p>
          ) : null}
          <nav aria-label="Breadcrumb" className="text-[0.8125rem] text-ink-500">
            <ol className="flex flex-wrap items-center gap-1.5">
              <li>
                <Link href="/" className="hover:text-violet-700">Home</Link>
              </li>
              <li aria-hidden="true">/</li>
              <li>
                <Link href={`/${collection}`} className="hover:text-violet-700">{sectionLabel}</Link>
              </li>
              <li aria-hidden="true">/</li>
              <li aria-current="page" className="truncate text-ink-700">{article.category}</li>
            </ol>
          </nav>
          <h1 className="t-h1 mt-5 text-balance text-ink-950">{article.title}</h1>
          <p className="t-lead mt-5 text-ink-700">{article.description}</p>
          <p className="mt-6 flex flex-wrap items-center gap-x-3 gap-y-1 text-[0.875rem] text-ink-500">
            <span className="font-semibold text-ink-800">{article.author}</span>
            <span aria-hidden="true">·</span>
            <time dateTime={article.publishedAt}>{formatDate(article.publishedAt)}</time>
            <span aria-hidden="true">·</span>
            <span>{readingMinutes(article.body)} min read</span>
          </p>
          </div>
          </div>
        </Container>
      </header>

      <Container className="pb-20">
        <div className="mx-auto grid max-w-[1100px] gap-10 lg:grid-cols-[220px_minmax(0,1fr)] lg:gap-14">
          <aside className="hidden lg:block">
            {toc.length > 1 ? (
              <nav aria-label="On this page" className="sticky top-24">
                <p className="t-eyebrow text-ink-500">On this page</p>
                <ul className="mt-4 grid gap-2 border-l border-line">
                  {toc.map((t) => (
                    <li key={t.id}>
                      <a href={`#${t.id}`} className="-ml-px block border-l-2 border-transparent py-0.5 pl-4 text-[0.875rem] leading-snug text-ink-500 hover:border-violet-600 hover:text-ink-950">
                        {t.text}
                      </a>
                    </li>
                  ))}
                </ul>
              </nav>
            ) : null}
          </aside>
          <div className="min-w-0">
            <Markdown source={article.body} />

            {related.length > 0 ? (
              <section aria-labelledby="related-title" className="mt-16 max-w-[68ch] border-t border-line pt-10">
                <h2 id="related-title" className="font-display text-[1.25rem] font-bold text-ink-950">Related reading</h2>
                <ul className="mt-5 grid gap-3">
                  {related.map((r) => (
                    <li key={r.href}>
                      <Link href={r.href} className="group flex items-start justify-between gap-4 rounded-2xl border border-line p-4 transition-colors hover:border-lavender-300 hover:bg-mist">
                        <span>
                          <span className="block font-semibold text-ink-950">{r.title}</span>
                          {r.description ? <span className="mt-1 block text-[0.875rem] text-ink-500">{r.description}</span> : null}
                        </span>
                        <IconArrowRight className="mt-1 size-4 shrink-0 text-violet-700 transition-transform group-hover:translate-x-0.5" />
                      </Link>
                    </li>
                  ))}
                </ul>
              </section>
            ) : null}

            <aside className="mt-12 max-w-[68ch] overflow-hidden rounded-[24px] bg-night-950 p-7 text-white sm:p-8">
              <p className="font-display text-[1.3rem] font-bold tracking-[-0.02em]">Set up your first automation</p>
              <p className="mt-2 text-[0.95rem] text-night-200">One private reply per matching comment, with clear plan limits.</p>
              <div className="mt-5 flex flex-wrap gap-3">
                <ButtonLink href="/signup" variant="light" size="md">Get Started</ButtonLink>
                <ButtonLink href="/pricing" variant="outline-light" size="md">View Pricing</ButtonLink>
              </div>
            </aside>
          </div>
        </div>
      </Container>
    </article>
  );
}
