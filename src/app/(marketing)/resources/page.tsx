import { PageHero } from "@/components/content/PageHero";
import { Container } from "@/components/ui/Container";
import { ArticleIndex } from "@/components/content/ArticleIndex";
import { readingMinutes } from "@/components/content/Markdown";
import { listArticles, formatDate } from "@/lib/content";
import { resourceCategories } from "@/content/resources";
import { pageMetadata } from "@/lib/seo";

export const metadata = pageMetadata({
  title: "Guides: Instagram comment-to-DM setup and best practice",
  description: "Plain-language guides to Instagram comment-to-DM automation: eligibility, setup, writing your private reply, keywords and delivery statuses.",
  path: "/resources",
});

export default function Page() {
  const items = listArticles("resources").map((a) => ({
    href: `/resources/${a.slug}`,
    title: a.title,
    description: a.description,
    category: a.category,
    date: formatDate(a.publishedAt),
    minutes: readingMinutes(a.body),
  }));
  return (
    <>
      <PageHero eyebrow="Guides" title={<>Practical guides for <span className="text-gradient">comment-to-DM</span></>} description="Setup, eligibility, writing your reply and understanding delivery — explained in plain language." />
      <Container className="pb-24">
        <ArticleIndex items={items} categories={[...resourceCategories]} label="Guides" />
      </Container>
    </>
  );
}
