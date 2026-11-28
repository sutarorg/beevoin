import type { ReplyRetryResult } from "@/lib/api/dashboard-contracts";
import { fmtNum } from "./format";

const plural = (n: number, one: string, many: string) => `${fmtNum(n)} ${n === 1 ? one : many}`;

/** Truthful summary of "Retry eligible failed replies" (D2). Counts come only from the backend's per-comment results. */
export function retrySummary(r: ReplyRetryResult): string {
  if (r.attempted === 0) {
    return "Nothing to retry right now. Only replies Instagram turned down temporarily (rate limit or an Instagram error) in the last 7 days can be retried. Unconfirmed replies are never resent, to avoid duplicates.";
  }
  const by = (s: string) => r.results.filter((x) => x.state === s).length;
  const sent = by("SENT");
  const unconfirmed = by("AMBIGUOUS");
  const failed = r.attempted - sent - unconfirmed;
  const parts = [`${plural(sent, "reply", "replies")} sent`];
  if (failed > 0) parts.push(`${fmtNum(failed)} still not sent`);
  if (unconfirmed > 0) parts.push(`${fmtNum(unconfirmed)} unconfirmed (won’t be resent)`);
  return `Retried ${plural(r.attempted, "comment", "comments")}: ${parts.join(", ")}.`;
}
