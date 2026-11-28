"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useReducer, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import type { InstagramMedia } from "@/lib/api/dashboard-contracts";
import { checkMediaEligibility, checkPublishRequest, publishAutomation, validateAutomationConfig } from "@/app/actions/dashboard";
import {
  accountProblem, activeSteps, errorsFor, furthestReachable, issueCopy, nameRules, sameDraft, STEPS, stepComplete, stepIndex, suggestName, isSuggestedName, validateDraft, type StepId,
} from "@/lib/automation/validate";
import { newRequestKey, type PublishResponse } from "@/lib/automation/results";
import { explain, type Explained } from "@/lib/dashboard/errors";
import { getPlan } from "@/content/pricing";
import { fmtNum, quoteName } from "@/lib/dashboard/format";
import { mediaType as mediaTypeLabel } from "@/lib/dashboard/labels";
import { AccountAvatar, MediaThumb } from "@/components/dashboard/bits";
import { Notice, primaryBtn, secondaryBtn, ghostBtn } from "@/components/dashboard/ui";
import { ConfirmDialog, Spinner } from "@/components/dashboard/ConfirmDialog";
import { IconArrowRight } from "@/components/ui/Icons";
import { cn } from "@/lib/cn";
import { AccountStep } from "./AccountStep";
import { MediaStep } from "./MediaStep";
import { TriggerStep } from "./TriggerStep";
import { KeywordEditor } from "./KeywordEditor";
import { ReplyComposer } from "./ReplyComposer";
import { ReplyPreview } from "./ReplyPreview";
import { ReviewStep } from "./ReviewStep";
import { PublishStep, type PublishChoice } from "./PublishStep";
import { IssueList } from "./IssueList";
import { StepProgress, type StepView } from "./StepProgress";
import {
  baseDraft, clearStored, draftKey, isLocked, mediaFromAutomation, readStored, reducer, storageKey, writeStored, type BuilderState, type MediaCheck, type PublishState,
} from "./state";
import type { BuilderEnv } from "./types";

const offline: Explained = { title: "Couldn’t reach Beevo", message: "Check your connection and try again. Your settings are kept here.", tone: "error", retry: true };
const uncertain: Explained = {
  title: "We couldn’t confirm whether this was saved",
  message: "The connection dropped before Beevo answered. Your settings are kept here. Check again before trying anything else — nothing will be published twice.",
  retry: true,
  tone: "pending",
};

const STEP_INTRO: Record<StepId, string> = {
  account: "Pick the Instagram Professional account whose post you want to automate.",
  content: "Choose one post. Beevo watches comments on this post only.",
  trigger: "Decide which comments get your private reply.",
  keywords: "Comments that contain one of these words or phrases get the private reply.",
  reply: "Write the one private message people receive after commenting.",
  review: "Check every setting. Beevo runs a final check before anything goes live.",
  publish: "Nothing is live until Beevo confirms it.",
};

function initialState(env: BuilderEnv, startStep?: StepId): BuilderState {
  const base = baseDraft(env.automation);
  if (env.mode === "create" && !base.accountId) {
    const usable = env.accounts.filter((a) => !accountProblem(a));
    if (usable.length === 1 && env.accounts.length === 1) base.accountId = usable[0].id;
  }
  const stored = typeof window === "undefined" ? null : readStored(storageKey(env.automation));
  const draft = stored?.draft ?? base;
  const restored = Boolean(stored && !sameDraft(stored.draft, base));
  const mediaInfo: InstagramMedia | null = env.automation && draft.mediaId === env.automation.media.id ? mediaFromAutomation(env.automation) : null;
  const issues = validateDraft(draft, { account: draft.accountId ? env.accounts.find((a) => a.id === draft.accountId) ?? null : undefined });
  // An explicit step in the URL (a "fix this" link) wins over the step remembered in this tab.
  const wanted = startStep ?? stored?.step ?? (env.mode === "edit" ? "review" : "account");
  // Never open on a step whose earlier steps are incomplete.
  const furthest = furthestReachable(issues, draft);
  let step: StepId = stepIndex(wanted) > stepIndex(furthest) ? furthest : wanted;
  const pending = stored?.pending ?? null;
  if (pending) step = "publish";
  else if (step === "publish") step = "review";
  const mediaCheck: MediaCheck | null = draft.accountId && draft.mediaId ? { mediaId: draft.mediaId, status: "checking" } : null;
  const publish: PublishState = pending ? { status: "checking", requestKey: pending.requestKey, publish: pending.publish } : { status: "idle", requestKey: null };
  return {
    draft,
    step,
    mediaInfo,
    mediaCheck,
    // With no name yet, the Review effect first suggests one, then runs the check.
    server: step === "review" && draft.name.trim() ? { key: draftKey(draft), status: "checking" } : null,
    publish,
    attempted: [],
    restored,
  };
}

export function AutomationBuilder({ env, connect, startStep, onExit, onSaved }: {
  env: BuilderEnv;
  connect?: { status: "success" | "cancelled" | "error"; reason?: string } | null;
  startStep?: StepId;
  /** Edit mode: leave the editor (after confirming discards). */
  onExit?: () => void;
  /** Edit mode: called after a backend-confirmed save. */
  onSaved?: () => void;
}) {
  const router = useRouter();
  const key = storageKey(env.automation);
  const [state, dispatch] = useReducer(reducer, undefined, () => initialState(env, startStep));
  const [confirmDiscard, setConfirmDiscard] = useState(false);
  const [notice, setNotice] = useState<{ status: "success" | "cancelled" | "error"; reason?: string } | null>(connect ?? null);
  const headingRef = useRef<HTMLHeadingElement>(null);
  const summaryRef = useRef<HTMLDivElement>(null);
  const shownStep = useRef(state.step);
  const inFlight = useRef(false);
  /** Draft key for which “Continue to publish” was pressed while the final check was running: advance when it passes. */
  const advanceKey = useRef<string | null>(null);

  const { draft } = state;
  const account = draft.accountId ? env.accounts.find((a) => a.id === draft.accountId) ?? null : null;
  const issues = useMemo(() => {
    const c = state.mediaCheck;
    const media = c?.mediaId === draft.mediaId && c.status === "bad" ? { eligible: false, ineligibleReason: c.reason } : state.mediaInfo;
    return validateDraft(draft, { account: draft.accountId ? account : undefined, media });
  }, [draft, account, state.mediaCheck, state.mediaInfo]);
  const currentKey = draftKey(draft);
  const serverFresh = state.server?.key === currentKey;
  const serverValid = serverFresh && state.server?.status === "done" && state.server.result.valid;
  /** The final check passed except for plan allowance: publishing is blocked, but saving a draft (or saving a paused one) is allowed. */
  const planBlockedOnly = (() => {
    if (!serverFresh || state.server?.status !== "done" || state.server.result.valid) return false;
    const errs = state.server.result.issues.filter((i) => i.severity === "error");
    return errs.length > 0 && errs.every((i) => i.field === "plan") && state.server.result.conflicts.length === 0;
  })();
  const locked = isLocked(state);
  const dirty = !sameDraft(draft, baseDraft(env.automation)) && state.publish.status !== "done";

  /* ───────── server calls (results only are dispatched asynchronously) ───────── */
  const fetchMediaCheck = useCallback(async (accountId: string, mediaId: string): Promise<boolean> => {
    let ok = false;
    try {
      const r = await checkMediaEligibility(accountId, mediaId);
      if (r.ok) {
        ok = r.data.eligible;
        dispatch({
          type: "media_check",
          check: r.data.eligible ? { mediaId, status: "ok" } : { mediaId, status: "bad", reason: r.data.reason ?? "unavailable" },
          media: r.data.media,
        });
      } else dispatch({ type: "media_check", check: { mediaId, status: "error", error: r.error } });
    } catch {
      dispatch({ type: "media_check", check: { mediaId, status: "error", error: offline } });
    }
    return ok;
  }, []);

  const automationId = env.automation?.id ?? null;
  const fetchValidation = useCallback(async (d: typeof draft, k: string) => {
    try {
      const r = await validateAutomationConfig({ draft: d, automationId, intent: "publish" });
      dispatch({ type: "server", check: r.ok ? { key: k, status: "done", result: r.data } : { key: k, status: "error", error: r.error } });
      if (advanceKey.current === k) {
        advanceKey.current = null;
        if (r.ok && r.data.valid) dispatch({ type: "go", step: "publish" });
      }
    } catch {
      dispatch({ type: "server", check: { key: k, status: "error", error: offline } });
    }
  }, [automationId]);

  const applyPublish = useCallback((r: PublishResponse, requestKey: string, publish: boolean) => {
    if (r.ok) dispatch({ type: "publish", state: { status: "done", requestKey, publish, result: r.data, recovered: Boolean(r.recovered) } });
    else if (r.kind === "invalid") dispatch({ type: "publish", state: { status: "invalid", requestKey, publish, error: r.error, issues: r.issues, validation: r.validation } });
    else dispatch({ type: "publish", state: { status: r.kind, requestKey, publish, error: r.error } });
  }, []);

  const fetchRequest = useCallback(async (requestKey: string, publish: boolean) => {
    let r: PublishResponse;
    try {
      r = await checkPublishRequest(requestKey);
    } catch {
      r = { ok: false, kind: "uncertain", error: uncertain };
    }
    applyPublish(r, requestKey, publish);
  }, [applyPublish]);

  // Mount: refresh facts restored from storage (media eligibility, final check, an in-flight publish).
  const mounted = useRef(false);
  useEffect(() => {
    if (mounted.current) return;
    mounted.current = true;
    const s = state;
    if (s.mediaCheck?.status === "checking" && s.draft.accountId && s.draft.mediaId) void fetchMediaCheck(s.draft.accountId, s.draft.mediaId);
    if (s.server?.status === "checking") void fetchValidation(s.draft, s.server.key);
    if (s.publish.status === "checking") void fetchRequest(s.publish.requestKey, s.publish.publish);
    if (connect) window.history.replaceState(null, "", window.location.pathname + (env.mode === "edit" ? "?edit=1" : ""));
  }, [state, fetchMediaCheck, fetchValidation, fetchRequest, connect, env.mode]);

  // Autosave (IDs and text only) on every change.
  useEffect(() => {
    writeStored(key, state);
  }, [key, state]);

  // Unsaved-changes guard for closing or reloading the tab.
  // Only while there is unsaved input or a publish whose outcome isn't known yet — never after a confirmed result.
  const guardLeave = dirty || (locked && state.publish.status !== "done");
  useEffect(() => {
    if (!guardLeave) return;
    const h = (e: BeforeUnloadEvent) => {
      e.preventDefault();
    };
    window.addEventListener("beforeunload", h);
    return () => window.removeEventListener("beforeunload", h);
  }, [guardLeave]);

  // Move focus to the step heading on every step change (not on first load; safe under StrictMode double effects).
  useEffect(() => {
    if (shownStep.current === state.step) return;
    shownStep.current = state.step;
    headingRef.current?.focus();
  }, [state.step]);

  /* ───────── navigation ───────── */
  const runValidation = useCallback((d: typeof draft) => {
    const k = draftKey(d);
    dispatch({ type: "server", check: { key: k, status: "checking" } });
    void fetchValidation(d, k);
  }, [fetchValidation]);

  // On Review, re-run the final check shortly after any change (e.g. renaming), so the result is never stale for long.
  const needsCheck = state.step === "review" && !locked && !serverFresh && state.server?.status !== "checking";
  useEffect(() => {
    if (!needsCheck) return;
    const t = window.setTimeout(() => {
      // Opened straight on Review (restored or edited) with no name yet: offer the usual suggestion first.
      if (!state.server && !draft.name.trim() && draft.accountId && draft.mediaId) {
        dispatch({ type: "name", value: suggestName(draft, state.mediaInfo) });
        return; // the name change makes the check stale, which schedules it again
      }
      runValidation(draft);
    }, 700);
    return () => window.clearTimeout(t);
  }, [needsCheck, currentKey, draft, runValidation, state.mediaInfo, state.server]);

  const enterReview = () => {
    let d = draft;
    if (isSuggestedName(d.name, state.mediaInfo)) {
      const name = suggestName(d, state.mediaInfo);
      if (name !== d.name) {
        dispatch({ type: "name", value: name });
        d = { ...d, name };
      }
    }
    dispatch({ type: "go", step: "review" });
    if (!serverFresh || state.server?.status === "error") runValidation(d);
  };

  const go = (step: StepId) => {
    if (locked && state.publish.status !== "done") return;
    if (step === "review") enterReview();
    else dispatch({ type: "go", step });
  };

  const focusSummary = () => requestAnimationFrame(() => summaryRef.current?.focus());

  const next = async () => {
    const s = state.step;
    if (s === "keywords" && draft.triggerType !== "keyword") return go("reply");
    const errs = errorsFor(issues, s);
    if (errs.length) {
      dispatch({ type: "attempt", step: s });
      focusSummary();
      return;
    }
    if (s === "account") return go("content");
    if (s === "content") {
      const c = state.mediaCheck;
      if (c?.mediaId === draft.mediaId && c.status === "ok") return go("trigger");
      if (c?.mediaId === draft.mediaId && c.status === "checking") return;
      dispatch({ type: "media_check", check: { mediaId: draft.mediaId!, status: "checking" } });
      const ok = await fetchMediaCheck(draft.accountId!, draft.mediaId!);
      if (ok) dispatch({ type: "go", step: "trigger" });
      else {
        dispatch({ type: "attempt", step: s });
        focusSummary();
      }
      return;
    }
    if (s === "trigger") return go(draft.triggerType === "keyword" ? "keywords" : "reply");
    if (s === "keywords") return go("reply");
    if (s === "reply") return go("review");
    if (s === "review") {
      if (serverValid || planBlockedOnly) return go("publish");
      dispatch({ type: "attempt", step: s });
      if (!serverFresh || state.server?.status === "error") {
        advanceKey.current = currentKey;
        runValidation(draft);
      } else if (state.server?.status === "checking") advanceKey.current = currentKey;
      focusSummary();
    }
  };

  const prev = () => {
    const order = activeSteps(draft);
    const i = order.indexOf(state.step);
    if (i > 0) go(order[i - 1]);
  };

  /* ───────── publish ───────── */
  const submit = async (publish: boolean) => {
    if (inFlight.current) return;
    if (state.publish.status === "uncertain" || state.publish.status === "checking") return;
    inFlight.current = true;
    const requestKey = state.publish.requestKey ?? newRequestKey();
    dispatch({ type: "publish", state: { status: "submitting", requestKey, publish } });
    if (state.step !== "publish") dispatch({ type: "go", step: "publish" });
    try {
      let r: PublishResponse;
      try {
        r = await publishAutomation({ id: env.automation?.id, version: env.automation?.version, draft, requestKey, publish });
      } catch {
        // The request may or may not have reached Beevo: ask by requestKey instead of re-sending.
        dispatch({ type: "publish", state: { status: "checking", requestKey, publish } });
        try {
          r = await checkPublishRequest(requestKey);
        } catch {
          r = { ok: false, kind: "uncertain", error: uncertain };
        }
      }
      applyPublish(r, requestKey, publish);
      if (r.ok) clearStored(key);
      else if (r.kind === "invalid") requestAnimationFrame(() => document.getElementById("publish-issues")?.focus());
    } finally {
      inFlight.current = false;
    }
  };

  const recheckPublish = async () => {
    if (inFlight.current || !("requestKey" in state.publish) || !state.publish.requestKey) return;
    if (state.publish.status === "idle") return;
    inFlight.current = true;
    const { requestKey } = state.publish;
    const publish = "publish" in state.publish ? state.publish.publish : true;
    dispatch({ type: "publish", state: { status: "checking", requestKey, publish } });
    try {
      await fetchRequest(requestKey, publish);
    } finally {
      inFlight.current = false;
    }
  };

  const startOver = () => {
    clearStored(key);
    setConfirmDiscard(false);
    if (env.mode === "edit") {
      onExit?.();
      return;
    }
    dispatch({ type: "reset", state: { ...initialStateFresh(env), restored: false } });
  };

  /* ───────── derived view data ───────── */
  const order = activeSteps(draft);
  const furthest = furthestReachable(issues, draft);
  const stepViews: StepView[] = STEPS.map((s) => {
    const skipped = s.id === "keywords" && draft.triggerType === "any_comment";
    const reachable = s.id === "publish" ? serverValid || planBlockedOnly || state.publish.status !== "idle" : stepIndex(s.id) <= stepIndex(furthest) || skipped;
    const complete = s.id === "review" ? serverValid : stepComplete(s.id, issues, draft) && stepIndex(s.id) < stepIndex(state.step);
    const blocked = state.attempted.includes(s.id) && errorsFor(issues, s.id).length > 0;
    return { id: s.id, reachable: reachable && !skipped, state: skipped ? "skipped" : s.id === state.step ? "current" : blocked ? "blocked" : complete ? "complete" : "upcoming" };
  });
  const idx = stepIndex(state.step);
  const meta = STEPS[idx];
  const showErrors = state.attempted.includes(state.step);
  const stepErrors = showErrors ? errorsFor(issues, state.step) : [];
  const plan = env.plan ? getPlan(env.plan.id) : undefined;
  const usage = env.usage;
  const atAutomationLimit = usage ? usage.activeAutomations.used >= usage.activeAutomations.limit : false;
  const addsSlot = env.mode === "create" || env.automation?.status !== "active";
  const planInactive = !env.plan || env.plan.status !== "active";
  const isLast = state.step === "publish";
  const mediaChecking = state.mediaCheck?.mediaId === draft.mediaId && state.mediaCheck?.status === "checking";

  const choices: PublishChoice[] = (() => {
    const blockedReason = planBlockedOnly
      ? "Your plan’s active automation limit is reached. Pause another automation or change plan to publish."
      : !serverValid ? "Run the final check on the Review step first." : undefined;
    const cur = env.automation?.status;
    if (env.mode === "create" || cur === "draft")
      return [
        { publish: true, label: env.mode === "create" ? "Publish automation" : "Publish", pendingLabel: "Publishing…", primary: true, disabled: !serverValid, reason: blockedReason },
        { publish: false, label: "Save as draft", pendingLabel: "Saving draft…", primary: false },
      ];
    if (cur === "active") return [{ publish: true, label: "Save changes", pendingLabel: "Saving…", primary: true, disabled: !serverValid, reason: blockedReason ?? "It stays active. Changes apply to new comments after Beevo confirms the save." }];
    return [
      { publish: false, label: "Save changes", pendingLabel: "Saving…", primary: false },
      { publish: true, label: "Save and resume", pendingLabel: "Resuming…", primary: true, disabled: !serverValid, reason: blockedReason },
    ];
  })();

  const summaryText = (() => {
    const who = account ? `@${account.username}` : "your account";
    const where = `the selected ${state.mediaInfo ? mediaTypeLabel[state.mediaInfo.type].toLowerCase() : "post"}`;
    const when = draft.triggerType === "keyword"
      ? `When someone leaves a comment containing ${draft.keywords.slice(0, 3).map((k) => `“${k}”`).join(", ")}${draft.keywords.length > 3 ? ` or ${draft.keywords.length - 3} more` : ""} on ${where}`
      : `When someone comments on ${where}`;
    return `${when}, ${who} sends them one private reply — once per comment.`;
  })();

  /* ───────── render ───────── */
  const connectNotice = notice ? (
    notice.status === "success" ? (
      <Notice tone="success" title="Instagram connected" live>Choose the account below to continue. Your progress was kept.</Notice>
    ) : notice.status === "cancelled" ? (
      <Notice tone="info" title="Instagram connection cancelled" live>Nothing was changed. You can try again whenever you’re ready.</Notice>
    ) : (
      <Notice tone="error" title={explain({ code: "unknown", message: "", reason: notice.reason }).title} live>
        {notice.reason ? explain({ code: "unknown", message: "", reason: notice.reason }).message : "Instagram didn’t complete the connection. Please try again."}
      </Notice>
    )
  ) : null;

  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-5">
      {/* Builder header */}
      <header className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div className="min-w-0">
          {env.mode === "create" ? (
            <Link href="/dashboard/automations" className="text-[0.85rem] font-semibold text-ink-500 hover:text-violet-800 hover:underline">← Automations</Link>
          ) : null}
          <h1 className="mt-1 font-display text-[1.6rem] font-extrabold leading-tight tracking-[-0.02em] text-ink-950 sm:text-[1.85rem] [overflow-wrap:anywhere]">
            {env.mode === "create" ? "Create automation" : `Edit ${quoteName(env.automation?.name ?? "")}`}
          </h1>
          <p className="mt-1 text-[0.9rem] text-ink-500">
            {env.mode === "create" ? "One post, one trigger, one private reply. Nothing goes live until you publish." : "Changes apply only after Beevo confirms the save."}
          </p>
        </div>
        <div className="flex shrink-0 items-center gap-2">
          {dirty && !locked ? <span className="hidden text-[0.8rem] text-ink-500 md:inline">Progress kept in this tab</span> : null}
          {env.mode === "edit" ? (
            <button type="button" onClick={() => (dirty ? setConfirmDiscard(true) : startOver())} disabled={state.publish.status === "submitting" || state.publish.status === "checking"} className={secondaryBtn}>
              {dirty ? "Discard changes" : "Close editor"}
            </button>
          ) : dirty && !locked ? (
            <button type="button" onClick={() => setConfirmDiscard(true)} className={ghostBtn}>Start over</button>
          ) : null}
        </div>
      </header>

      {connectNotice ? <div className="grid gap-2">{connectNotice}<button type="button" onClick={() => setNotice(null)} className="w-fit text-[0.8rem] font-semibold text-ink-500 hover:underline">Dismiss</button></div> : null}
      {state.restored && state.publish.status === "idle" ? (
        <Notice tone="info" title="We restored your unsaved changes" action={<button type="button" onClick={() => dispatch({ type: "dismiss_restored" })} className="inline-flex h-9 items-center rounded-full bg-white px-4 text-[0.85rem] font-semibold text-ink-950 ring-1 ring-black/10">OK</button>}>
          They were kept in this browser tab. {env.mode === "edit" ? "Use “Discard changes” to go back to the saved version." : "Use “Start over” to clear them."}
        </Notice>
      ) : null}
      {state.publish.status !== "done" && addsSlot ? (
        planInactive ? (
          <Notice tone="info" title="Publishing needs an active plan">You can set everything up and save a draft. <Link href="/dashboard/billing#plans" className="font-semibold underline underline-offset-2">Choose a plan</Link> to publish.</Notice>
        ) : atAutomationLimit && usage ? (
          <Notice tone="warning" title={`All ${fmtNum(usage.activeAutomations.limit)} active automations on your ${plan?.name ?? "current"} plan are in use`}>
            You can save a draft now. To publish, pause another automation or <Link href="/dashboard/billing#plans" className="font-semibold underline underline-offset-2">change plan</Link>.
          </Notice>
        ) : null
      ) : null}

      <StepProgress steps={stepViews} current={state.step} onGo={go} disabled={locked} />

      <div className="grid grid-cols-[minmax(0,1fr)] gap-6 xl:grid-cols-[minmax(0,1fr)_340px]">
        <section aria-labelledby="builder-step-title" className="min-w-0 rounded-3xl border border-line bg-white p-4 shadow-soft sm:p-6">
          <p className="text-[0.75rem] font-semibold uppercase tracking-[0.08em] text-violet-700" aria-hidden="true">Step {idx + 1} of {STEPS.length}</p>
          <h2 id="builder-step-title" ref={headingRef} tabIndex={-1} className="mt-1 font-display text-[1.3rem] font-bold leading-tight text-ink-950 outline-none sm:text-[1.45rem]">
            <span className="sr-only">Step {idx + 1} of {STEPS.length}: </span>{meta.title}
          </h2>
          <p className="mt-1 text-[0.9rem] text-ink-700">{STEP_INTRO[state.step]}</p>

          {stepErrors.length ? (
            <div className="mt-4" ref={summaryRef} tabIndex={-1}>
              <IssueList title={stepErrors.length === 1 ? "Fix this to continue" : `Fix these ${stepErrors.length} things to continue`} issues={stepErrors} />
            </div>
          ) : showErrors && state.step === "review" && !serverValid ? (
            <div className="mt-4 outline-none" ref={summaryRef} tabIndex={-1} role="alert">
              <Notice tone={serverFresh && state.server?.status === "checking" ? "info" : "warning"} title={!serverFresh || state.server?.status === "checking" ? "Waiting for Beevo’s final check" : state.server?.status === "error" ? "The final check didn’t run" : "Beevo’s final check found something to fix"}>
                {!serverFresh || state.server?.status === "checking" ? "You can continue once the check finishes." : state.server?.status === "error" ? "Try the check again before publishing." : "Publishing stays blocked until it’s fixed."}{" "}
                <a href="#server-check" className="font-semibold underline underline-offset-2">See the final check</a>
              </Notice>
            </div>
          ) : <div ref={summaryRef} tabIndex={-1} className="outline-none" />}

          <div className="mt-5">
            {state.step === "account" ? (
              <AccountStep env={env} selectedId={draft.accountId} onSelect={(id) => dispatch({ type: "account", id })} locked={locked} />
            ) : state.step === "content" ? (
              account ? (
                <MediaStep
                  key={account.id}
                  account={account}
                  selectedId={draft.mediaId}
                  selected={state.mediaInfo}
                  check={state.mediaCheck}
                  onSelect={(m) => {
                    dispatch({ type: "media", media: m });
                    if (m.eligible) {
                      dispatch({ type: "media_check", check: { mediaId: m.id, status: "checking" } });
                      void fetchMediaCheck(account.id, m.id);
                    }
                  }}
                  onRecheck={() => {
                    if (!draft.mediaId) return;
                    dispatch({ type: "media_check", check: { mediaId: draft.mediaId, status: "checking" } });
                    void fetchMediaCheck(account.id, draft.mediaId);
                  }}
                  locked={locked}
                />
              ) : (
                <Notice tone="warning" title="Choose an account first"><button type="button" className="font-semibold underline" onClick={() => go("account")}>Go to step 1</button></Notice>
              )
            ) : state.step === "trigger" ? (
              <TriggerStep value={draft.triggerType} onChange={(v) => dispatch({ type: "trigger", value: v })} locked={locked} />
            ) : state.step === "keywords" ? (
              <KeywordEditor
                trigger={draft.triggerType}
                keywords={draft.keywords}
                issues={issues}
                showErrors={showErrors}
                onAdd={(k) => dispatch({ type: "keywords_add", keywords: k })}
                onRemove={(i) => dispatch({ type: "keyword_remove", index: i })}
                onUseKeywords={() => dispatch({ type: "trigger", value: "keyword" })}
                locked={locked}
              />
            ) : state.step === "reply" ? (
              <div className="grid gap-6">
                <ReplyComposer
                  text={draft.reply.text}
                  links={draft.reply.links}
                  issues={issues}
                  showErrors={showErrors}
                  onText={(v) => dispatch({ type: "text", value: v })}
                  onLinks={(v) => dispatch({ type: "links", value: v })}
                  locked={locked}
                />
                <div className="xl:hidden"><ReplyPreview username={account?.username ?? null} text={draft.reply.text} links={draft.reply.links} compact /></div>
              </div>
            ) : state.step === "review" ? (
              <ReviewStep
                env={env}
                draft={draft}
                account={account}
                media={state.mediaInfo}
                mediaCheck={state.mediaCheck}
                server={state.server}
                serverFresh={serverFresh}
                issues={issues}
                showErrors={showErrors}
                onEdit={go}
                onName={(v) => dispatch({ type: "name", value: v })}
                onRecheck={() => runValidation(draft)}
                locked={locked}
              />
            ) : (
              <PublishStep
                state={state.publish}
                choices={choices}
                onSubmit={(p) => void submit(p)}
                onCheck={() => void recheckPublish()}
                onFix={(s) => {
                  dispatch({ type: "publish", state: { status: "idle", requestKey: null } });
                  go(s);
                }}
                onDone={() => {
                  clearStored(key);
                  onSaved?.();
                }}
                onCreateAnother={env.mode === "create" ? () => { clearStored(key); dispatch({ type: "reset", state: initialStateFresh(env) }); } : undefined}
                onReload={() => {
                  clearStored(key);
                  router.refresh();
                  onExit?.();
                }}
                summary={summaryText}
                mode={env.mode}
              />
            )}
          </div>

          {/* Navigation controls: in normal flow (never fixed), so they can’t cover fields or sit under the on-screen keyboard. */}
          {state.publish.status !== "done" ? (
            <div className="mt-8 flex flex-col-reverse gap-2.5 border-t border-line pt-5 sm:flex-row sm:items-center sm:justify-between">
              {order.indexOf(state.step) > 0 ? (
                <button type="button" onClick={prev} disabled={locked} className={cn(secondaryBtn, "h-12 w-full px-6 sm:w-auto")}>Previous</button>
              ) : <span className="hidden sm:block" />}
              {!isLast ? (
                <button type="button" onClick={() => void next()} disabled={locked || mediaChecking || (state.step === "review" && state.server?.status === "checking" && serverFresh)} className={cn(primaryBtn, "h-12 w-full px-6 sm:w-auto")}>
                  {mediaChecking && state.step === "content" ? <><Spinner /> Checking post…</> : state.step === "review" ? <>Continue to publish <IconArrowRight className="size-4" aria-hidden="true" /></> : <>Continue <IconArrowRight className="size-4" aria-hidden="true" /></>}
                </button>
              ) : null}
            </div>
          ) : null}
          {state.step === "review" && showErrors && !serverValid && state.server?.status === "done" && serverFresh ? (
            <p className="mt-3 text-[0.85rem] text-ink-500 sm:text-right">Fix the items above to publish{choices.some((c) => !c.publish) ? <>, or <button type="button" className="font-semibold text-violet-700 underline underline-offset-2" onClick={() => void submit(false)} disabled={locked || errorsFor(issues, "review").length > 0}>{env.mode === "create" || env.automation?.status === "draft" ? "save as a draft" : "save without resuming"}</button></> : null}.</p>
          ) : null}
        </section>

        {/* Contextual preview (desktop) */}
        <aside className="hidden min-w-0 xl:block" aria-label="Automation preview">
          <div className="sticky top-24 grid gap-4 rounded-3xl bg-lavender-50 p-5 ring-1 ring-lavender-200">
            <p className="text-[0.75rem] font-semibold uppercase tracking-[0.08em] text-ink-500">Your automation</p>
            <ul className="grid gap-3 text-[0.85rem]">
              <li className="flex items-center gap-2.5">
                {account ? <AccountAvatar account={account} size="sm" /> : <span className="size-8 shrink-0 rounded-full bg-lavender-200" aria-hidden="true" />}
                <span className="min-w-0 truncate font-semibold text-ink-950">{account ? `@${account.username}` : <span className="font-normal text-ink-500">No account yet</span>}</span>
              </li>
              <li className="flex items-center gap-2.5">
                {state.mediaInfo ? <MediaThumb url={state.mediaInfo.thumbnailUrl} type={state.mediaInfo.type} size="sm" /> : <span className="size-10 shrink-0 rounded-lg bg-lavender-200" aria-hidden="true" />}
                <span className="line-clamp-2 min-w-0 text-ink-800 [overflow-wrap:anywhere]">{state.mediaInfo ? state.mediaInfo.caption?.trim() || mediaTypeLabel[state.mediaInfo.type] : <span className="text-ink-500">No post yet</span>}</span>
              </li>
              <li className="text-ink-800">
                <span className="font-semibold text-ink-950">Trigger: </span>
                {draft.triggerType === "any_comment" ? "Any comment" : draft.triggerType === "keyword" ? (draft.keywords.length ? <span className="[overflow-wrap:anywhere]">{draft.keywords.slice(0, 6).join(", ")}{draft.keywords.length > 6 ? ` +${draft.keywords.length - 6}` : ""}</span> : "Keywords (none yet)") : <span className="text-ink-500">Not chosen</span>}
              </li>
            </ul>
            <div className="border-t border-lavender-200 pt-4">
              <ReplyPreview username={account?.username ?? null} text={draft.reply.text} links={draft.reply.links} compact />
            </div>
          </div>
        </aside>
      </div>

      <ConfirmDialog
        open={confirmDiscard}
        title={env.mode === "edit" ? "Discard your changes?" : "Start over?"}
        confirmLabel={env.mode === "edit" ? "Discard changes" : "Clear and start over"}
        onConfirm={startOver}
        onCancel={() => setConfirmDiscard(false)}
      >
        <p>{env.mode === "edit" ? "Your unsaved edits are removed. The saved automation doesn’t change." : "Everything you’ve entered in this builder is cleared. Nothing has been published."}</p>
      </ConfirmDialog>
      <p className="sr-only" aria-live="polite">{draft.name.length > nameRules.maxLength ? issueCopy.name_too_long : ""}</p>
    </div>
  );
}

function initialStateFresh(env: BuilderEnv): BuilderState {
  const draft = baseDraft(env.automation);
  if (env.mode === "create") {
    const usable = env.accounts.filter((a) => !accountProblem(a));
    if (usable.length === 1 && env.accounts.length === 1) draft.accountId = usable[0].id;
  }
  return { draft, step: env.mode === "edit" ? "review" : "account", mediaInfo: env.automation ? mediaFromAutomation(env.automation) : null, mediaCheck: null, server: null, publish: { status: "idle", requestKey: null }, attempted: [], restored: false };
}

