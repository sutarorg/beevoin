import { PageHero } from "@/components/content/PageHero";
import { Container } from "@/components/ui/Container";
import { ArticleIndex } from "@/components/content/ArticleIndex";
import { readingMinutes } from "@/components/content/Markdown";
import { listArticles, formatDate } from "@/lib/content";
import { blogCategories } from "@/content/blog";
import { pageMetadata } from "@/lib/seo";

export const metadata = pageMetadata({
  title: "Blog: comment-to-DM strategy, safety and use cases",
  description: "Articles from Beevo on Instagram comment-to-DM: why the first reply matters, link in bio vs DMs, use cases in India, and connecting tools safely.",
  path: "/blog",
});

export default function Page() {
  const items = listArticles("blog").map((a) => ({
    href: `/blog/${a.slug}`,
    title: a.title,
    description: a.description,
    category: a.category,
    date: formatDate(a.publishedAt),
    minutes: readingMinutes(a.body),
  }));
  return (
    <>
      <PageHero eyebrow="Blog" title={<>Notes on <span className="text-gradient">comments, replies</span> and trust</>} description="Practical thinking for creators, coaches and businesses using Instagram comment-to-DM." />
      <Container className="pb-24">
        <ArticleIndex items={items} categories={[...blogCategories]} label="Blog" />
      </Container>
    </>
  );
}
