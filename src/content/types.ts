export type PublishState = "published" | "draft";

export interface Article {
  slug: string;
  title: string;
  /** Meta description and card summary (≤ 160 chars). */
  description: string;
  category: string;
  status: PublishState;
  /** ISO date (YYYY-MM-DD). */
  publishedAt: string;
  updatedAt?: string;
  author: string;
  /** Slugs of related articles in the same collection or `/path` internal links. */
  related?: string[];
  body: string;
}
