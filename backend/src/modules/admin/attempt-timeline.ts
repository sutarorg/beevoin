import type { MetaClassification, ReplyAttempt } from "../../generated/prisma/client.js";

export type AttemptStage = "reply_attempted" | "reply_sent" | "reply_unconfirmed" | "reply_failed";
export interface TimelineEntry { at: string; stage: AttemptStage; note: string }
type AttemptFacts = Pick<ReplyAttempt, "attempt" | "state" | "classification" | "startedAt" | "finishedAt" | "reconciledAt">;

const publicClass = (c: MetaClassification | null | undefined) => (!c ? "not attempted" : c === "timeout" ? "platform error" : c.replace(/_/g, " "));

/**
 * Timeline entries for one reply attempt, describing what happened *at the time* — not the attempt's current state.
 *
 * B-011: the row is updated in place when an admin resolves an AMBIGUOUS attempt (state → SENT or FAILED, with
 * reconciledAt set). Deriving the original entry from the current state rewrote history ("Instagram confirmed the
 * private reply" at the moment Instagram had in fact given no answer). Reconciliation only ever transitions an attempt
 * out of AMBIGUOUS (enforced by the `state: "AMBIGUOUS"` guard in PrivateRepliesService), so `reconciledAt` proves the
 * original outcome was "no definite answer".
 */
export function attemptTimeline(a: AttemptFacts): TimelineEntry[] {
  const out: TimelineEntry[] = [{ at: a.startedAt.toISOString(), stage: "reply_attempted", note: `Attempt ${a.attempt}` }];
  const wasAmbiguous = a.state === "AMBIGUOUS" || a.reconciledAt != null;
  if (a.finishedAt) {
    out.push(
      wasAmbiguous
        ? { at: a.finishedAt.toISOString(), stage: "reply_unconfirmed", note: "No definite answer from Instagram" }
        : a.state === "SENT"
          ? { at: a.finishedAt.toISOString(), stage: "reply_sent", note: "Instagram confirmed the private reply" }
          : { at: a.finishedAt.toISOString(), stage: "reply_failed", note: `Instagram error: ${publicClass(a.classification)}` },
    );
  }
  if (a.reconciledAt) {
    out.push(
      a.state === "SENT"
        ? { at: a.reconciledAt.toISOString(), stage: "reply_sent", note: "Admin checked with Instagram: the reply was delivered" }
        : { at: a.reconciledAt.toISOString(), stage: "reply_failed", note: "Admin marked the reply as not delivered" },
    );
  }
  return out;
}
