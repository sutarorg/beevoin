import { notFound } from "next/navigation";
import { ArticleLayout } from "@/components/content/ArticleLayout";
import { getArticle, routableArticles } from "@/lib/content";
import { pageMetadata } from "@/lib/seo";

export const dynamicParams = false;

export function generateStaticParams() {
  return routableArticles("resources").map((a) => ({ slug: a.slug }));
}

export async function generateMetadata({ params }: PageProps<"/resources/[slug]">) {
  const { slug } = await params;
  const a = getArticle("resources", slug);
  if (!a) return {};
  return pageMetadata({
    title: a.title,
    description: a.description,
    path: `/resources/${a.slug}`,
    type: "article",
    publishedTime: a.publishedAt,
    modifiedTime: a.updatedAt ?? a.publishedAt,
    noIndex: a.status === "draft",
  });
}

export default async function Page({ params }: PageProps<"/resources/[slug]">) {
  const { slug } = await params;
  const article = getArticle("resources", slug);
  if (!article) notFound();
  return <ArticleLayout article={article} collection="resources" />;
}
