import type { MetadataRoute } from "next";
import { site } from "@/lib/site";
import { listArticles } from "@/lib/content";
import { legalDocs } from "@/content/legal";

/** Lists only public, indexable, published pages. Drafts and private auth pages are excluded. */
export default function sitemap(): MetadataRoute.Sitemap {
  const u = (p: string) => `${site.url}${p}`;
  const core: { path: string; priority: number; freq: "weekly" | "monthly" | "yearly" }[] = [
    { path: "", priority: 1, freq: "weekly" },
    { path: "/features", priority: 0.9, freq: "monthly" },
    { path: "/how-it-works", priority: 0.9, freq: "monthly" },
    { path: "/pricing", priority: 0.9, freq: "monthly" },
    { path: "/faq", priority: 0.7, freq: "monthly" },
    { path: "/about", priority: 0.5, freq: "yearly" },
    { path: "/resources", priority: 0.7, freq: "weekly" },
    { path: "/blog", priority: 0.7, freq: "weekly" },
    { path: "/help", priority: 0.6, freq: "monthly" },
    { path: "/contact", priority: 0.5, freq: "yearly" },
    { path: "/signup", priority: 0.6, freq: "yearly" },
  ];
  return [
    ...core.map((c) => ({ url: u(c.path), changeFrequency: c.freq, priority: c.priority })),
    ...(["resources", "blog"] as const).flatMap((col) =>
      listArticles(col).map((a) => ({ url: u(`/${col}/${a.slug}`), lastModified: a.updatedAt ?? a.publishedAt, changeFrequency: "monthly" as const, priority: 0.6 })),
    ),
    ...legalDocs.map((d) => ({ url: u(`/${d.slug}`), lastModified: d.updatedAt, changeFrequency: "yearly" as const, priority: 0.3 })),
  ];
}
