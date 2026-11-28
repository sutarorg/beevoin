import type {
  Automation, AutomationDraft, AutomationPublishResult, AutomationValidationResult, InstagramMedia, TriggerType, ValidationIssue,
} from "@/lib/api/dashboard-contracts";
import type { Explained } from "@/lib/dashboard/errors";
import { draftFromAutomation, emptyDraft, STEPS, toInput, type StepId } from "@/lib/automation/validate";
import { normalizeKeyword } from "@/lib/automation/keywords";

export type MediaCheck =
  | { mediaId: string; status: "checking" }
  | { mediaId: string; status: "ok" }
  | { mediaId: string; status: "bad"; reason: InstagramMedia["ineligibleReason"] }
  | { mediaId: string; status: "error"; error: Explained };

export type ServerCheck =
  | { key: string; status: "checking" }
  | { key: string; status: "done"; result: AutomationValidationResult }
  | { key: string; status: "error"; error: Explained };

export type PublishState =
  | { status: "idle"; requestKey: string | null }
  | { status: "submitting" | "checking"; requestKey: string; publish: boolean }
  | { status: "uncertain" | "not_published" | "error"; requestKey: string; publish: boolean; error: Explained }
  | { status: "invalid"; requestKey: string; publish: boolean; error: Explained; issues: ValidationIssue[]; validation?: AutomationValidationResult }
  | { status: "done"; requestKey: string; publish: boolean; result: AutomationPublishResult; recovered: boolean };

export interface BuilderState {
  draft: AutomationDraft;
  step: StepId;
  /** Display data for the selected media. Never persisted (only the media ID is). */
  mediaInfo: InstagramMedia | null;
  mediaCheck: MediaCheck | null;
  server: ServerCheck | null;
  publish: PublishState;
  /** Steps where the user tried to continue: their errors are shown. */
  attempted: StepId[];
  restored: boolean;
}

export type BuilderAction =
  | { type: "go"; step: StepId }
  | { type: "attempt"; step: StepId }
  | { type: "name"; value: string }
  | { type: "account"; id: string }
  | { type: "media"; media: InstagramMedia }
  | { type: "trigger"; value: TriggerType }
  | { type: "keywords_add"; keywords: string[] }
  | { type: "keyword_remove"; index: number }
  | { type: "text"; value: string }
  | { type: "links"; value: string[] }
  | { type: "media_check"; check: MediaCheck; media?: InstagramMedia | null }
  | { type: "server"; check: ServerCheck }
  | { type: "publish"; state: PublishState }
  | { type: "dismiss_restored" }
  | { type: "reset"; state: BuilderState };

const EDITS = new Set<BuilderAction["type"]>(["name", "account", "media", "trigger", "keywords_add", "keyword_remove", "text", "links"]);

export function reducer(s: BuilderState, a: BuilderAction): BuilderState {
  // While an outcome is uncertain or in flight, the configuration is frozen so a retry can’t publish something different.
  if (EDITS.has(a.type) && isLocked(s)) return s;
  const edited = (draft: AutomationDraft, extra: Partial<BuilderState> = {}): BuilderState => ({
    ...s,
    ...extra,
    draft,
    // Any edit starts a fresh publish attempt (new requestKey on the next submit).
    publish: s.publish.status === "done" ? s.publish : { status: "idle", requestKey: null },
  });
  switch (a.type) {
    case "go":
      return { ...s, step: a.step };
    case "attempt":
      return s.attempted.includes(a.step) ? s : { ...s, attempted: [...s.attempted, a.step] };
    case "name":
      return edited({ ...s.draft, name: a.value });
    case "account":
      if (a.id === s.draft.accountId) return s;
      return edited({ ...s.draft, accountId: a.id, mediaId: null }, { mediaInfo: null, mediaCheck: null });
    case "media":
      return edited({ ...s.draft, mediaId: a.media.id }, {
        mediaInfo: a.media,
        mediaCheck: s.mediaCheck?.mediaId === a.media.id ? s.mediaCheck : null,
      });
    case "trigger":
      return edited({ ...s.draft, triggerType: a.value });
    case "keywords_add":
      return edited({ ...s.draft, keywords: [...s.draft.keywords, ...a.keywords.map(normalizeKeyword)] });
    case "keyword_remove":
      return edited({ ...s.draft, keywords: s.draft.keywords.filter((_, i) => i !== a.index) });
    case "text":
      return edited({ ...s.draft, reply: { ...s.draft.reply, text: a.value } });
    case "links":
      return edited({ ...s.draft, reply: { ...s.draft.reply, links: a.value } });
    case "media_check":
      if (a.check.mediaId !== s.draft.mediaId) return s; // stale answer for a previous selection
      return { ...s, mediaCheck: a.check, mediaInfo: a.media === undefined ? s.mediaInfo : a.media ?? s.mediaInfo };
    case "server":
      if (s.server && a.check.key !== s.server.key && a.check.status !== "checking") return s; // stale
      return { ...s, server: a.check };
    case "publish":
      return { ...s, publish: a.state };
    case "dismiss_restored":
      return { ...s, restored: false };
    case "reset":
      return a.state;
  }
}

export const isLocked = (s: Pick<BuilderState, "publish">) =>
  s.publish.status === "submitting" || s.publish.status === "checking" || s.publish.status === "uncertain" || s.publish.status === "done";

/** Stable identity of what would be sent; server validation results are tied to it. */
export const draftKey = (d: AutomationDraft) => JSON.stringify(toInput(d, "", true));

/* ───────── Persistence (sessionStorage: IDs and text only) ───────── */
const VERSION = 1;
interface Persisted {
  v: number;
  draft: AutomationDraft;
  step: StepId;
  /** Present when a publish attempt was in flight or uncertain: on reload Beevo checks it instead of re-submitting. */
  pending: { requestKey: string; publish: boolean } | null;
  savedAt: string;
}

export const storageKey = (automation?: Pick<Automation, "id" | "version">) =>
  automation ? `beevo:builder:edit:${automation.id}:v${automation.version}` : "beevo:builder:create";

function isDraft(d: unknown): d is AutomationDraft {
  if (!d || typeof d !== "object") return false;
  const x = d as AutomationDraft;
  return typeof x.name === "string"
    && (x.accountId === null || typeof x.accountId === "string")
    && (x.mediaId === null || typeof x.mediaId === "string")
    && (x.triggerType === null || x.triggerType === "any_comment" || x.triggerType === "keyword")
    && Array.isArray(x.keywords) && x.keywords.every((k) => typeof k === "string")
    && !!x.reply && typeof x.reply.text === "string" && Array.isArray(x.reply.links) && x.reply.links.every((l) => typeof l === "string");
}

export function readStored(key: string): Persisted | null {
  try {
    const raw = window.sessionStorage.getItem(key);
    if (!raw) return null;
    const p = JSON.parse(raw) as Persisted;
    if (p.v !== VERSION || !isDraft(p.draft) || !STEPS.some((s) => s.id === p.step)) return null;
    return p;
  } catch {
    return null;
  }
}

export function writeStored(key: string, s: BuilderState) {
  try {
    if (s.publish.status === "done") {
      window.sessionStorage.removeItem(key);
      return;
    }
    const pending = s.publish.status === "submitting" || s.publish.status === "checking" || s.publish.status === "uncertain"
      ? { requestKey: s.publish.requestKey, publish: s.publish.publish } : null;
    const p: Persisted = { v: VERSION, draft: s.draft, step: s.step, pending, savedAt: new Date().toISOString() };
    window.sessionStorage.setItem(key, JSON.stringify(p));
  } catch {
    /* storage full or disabled: the builder keeps working in memory */
  }
}

export function clearStored(key: string) {
  try {
    window.sessionStorage.removeItem(key);
  } catch {}
}

export function mediaFromAutomation(a: Automation): InstagramMedia {
  return {
    id: a.media.id,
    accountId: a.account.id,
    type: a.media.type,
    caption: a.media.caption,
    thumbnailUrl: a.media.thumbnailUrl,
    permalink: a.media.permalink,
    postedAt: a.media.postedAt ?? "",
    eligible: a.media.available && a.media.eligible,
    ineligibleReason: !a.media.available ? "unavailable" : a.media.eligible ? null : a.media.type === "reel" ? "reels_not_supported" : "unsupported_type",
  };
}

export function baseDraft(automation?: Automation): AutomationDraft {
  return automation ? draftFromAutomation(automation) : emptyDraft();
}
