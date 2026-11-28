import { resources } from "@/content/resources";
import { posts } from "@/content/blog";
import type { Article } from "@/content/types";

export type Collection = "resources" | "blog";

const sources: Record<Collection, Article[]> = { resources, blog: posts };

/** Drafts are previewable only in local development; they are never listed, indexed or built for production. */
export const showDrafts = process.env.NODE_ENV === "development";

export function listArticles(collection: Collection): Article[] {
  return sources[collection]
    .filter((a) => a.status === "published")
    .sort((a, b) => b.publishedAt.localeCompare(a.publishedAt));
}

export function routableArticles(collection: Collection): Article[] {
  return sources[collection].filter((a) => a.status === "published" || showDrafts);
}

export function getArticle(collection: Collection, slug: string): Article | undefined {
  const a = sources[collection].find((x) => x.slug === slug);
  if (!a) return undefined;
  if (a.status === "draft" && !showDrafts) return undefined;
  return a;
}

export interface RelatedLink {
  href: string;
  title: string;
  description?: string;
}

const staticTitles: Record<string, string> = {
  "/pricing": "Pricing",
  "/how-it-works": "How Beevo works",
  "/faq": "Frequently asked questions",
  "/features": "Features",
};

export function resolveRelated(collection: Collection, article: Article): RelatedLink[] {
  return (article.related ?? [])
    .map((ref): RelatedLink | null => {
      if (ref.startsWith("/")) {
        const [, col, slug] = ref.split("/");
        if ((col === "resources" || col === "blog") && slug) {
          const a = getArticle(col, slug);
          return a && a.status === "published" ? { href: ref, title: a.title, description: a.description } : null;
        }
        return { href: ref, title: staticTitles[ref] ?? ref };
      }
      const a = getArticle(collection, ref);
      return a && a.status === "published"
        ? { href: `/${collection}/${a.slug}`, title: a.title, description: a.description }
        : null;
    })
    .filter((x): x is RelatedLink => x !== null);
}

export function formatDate(iso: string): string {
  return new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "long", year: "numeric" }).format(new Date(iso + "T00:00:00Z"));
}
