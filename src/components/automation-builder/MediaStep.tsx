"use client";

import Image from "next/image";
import { useCallback, useEffect, useRef, useState, useTransition } from "react";
import type { InstagramAccount, InstagramMedia } from "@/lib/api/dashboard-contracts";
import { loadMedia, refreshMedia } from "@/app/actions/dashboard";
import { mediaProblem, issueCopy } from "@/lib/automation/validate";
import type { Explained } from "@/lib/dashboard/errors";
import { mediaType as mediaTypeLabel } from "@/lib/dashboard/labels";
import { fmtDate } from "@/lib/dashboard/format";
import { ExplainedNotice, Notice, secondaryBtn } from "@/components/dashboard/ui";
import { Spinner } from "@/components/dashboard/ConfirmDialog";
import { IconCheck, IconGrid, IconPlay } from "@/components/ui/Icons";
import { cn } from "@/lib/cn";
import type { MediaCheck } from "./state";

type ListState = { status: "loading" | "ready" | "error"; items: InstagramMedia[]; next: string | null; error: Explained | null };
const offline: Explained = { title: "Couldn’t load your posts", message: "Check your connection and try again.", tone: "error", retry: true };

/** Lists the account’s media from the backend (paged). Remount with `key={accountId}` when the account changes. */
export function MediaStep({ account, selectedId, selected, check, onSelect, onRecheck, error, locked }: {
  account: InstagramAccount;
  selectedId: string | null;
  selected: InstagramMedia | null;
  check: MediaCheck | null;
  onSelect: (m: InstagramMedia) => void;
  onRecheck: () => void;
  error?: string;
  locked?: boolean;
}) {
  const [list, setList] = useState<ListState>({ status: "loading", items: [], next: null, error: null });
  const [eligibleOnly, setEligibleOnly] = useState(false);
  const [refreshing, startRefresh] = useTransition();
  const seq = useRef(0);

  const fetchPage = useCallback(async (cursor: string | null, replace: boolean) => {
    const my = ++seq.current;
    let r: Awaited<ReturnType<typeof loadMedia>>;
    try {
      r = await loadMedia(account.id, cursor ?? undefined);
    } catch {
      r = { ok: false, error: offline };
    }
    if (my !== seq.current) return;
    setList((s) => (r.ok
      ? { status: "ready", items: replace ? r.data.items : [...s.items, ...r.data.items.filter((m) => !s.items.some((x) => x.id === m.id))], next: r.data.nextCursor, error: null }
      : { ...s, status: "error", error: r.error }));
  }, [account.id]);

  useEffect(() => {
    void fetchPage(null, true);
  }, [fetchPage]);

  const more = () => {
    setList((s) => ({ ...s, status: "loading", error: null }));
    void fetchPage(list.next, false);
  };
  const retry = () => {
    setList((s) => ({ ...s, status: "loading", error: null }));
    void fetchPage(list.items.length ? list.next : null, !list.items.length);
  };
  const resync = () =>
    startRefresh(async () => {
      try {
        const r = await refreshMedia(account.id);
        if (!r.ok) {
          setList((s) => ({ ...s, status: "error", error: r.error }));
          return;
        }
      } catch {
        setList((s) => ({ ...s, status: "error", error: offline }));
        return;
      }
      setList({ status: "loading", items: [], next: null, error: null });
      await fetchPage(null, true);
    });

  const items = eligibleOnly ? list.items.filter((m) => m.eligible) : list.items;
  const reelsHidden = !account.capabilities.reels;
  const selectedInList = list.items.some((m) => m.id === selectedId);
  const selectedProblem = check?.mediaId === selectedId && check.status === "bad" ? mediaProblem({ eligible: false, ineligibleReason: check.reason }) : null;

  return (
    <div className="grid gap-4">
      {reelsHidden ? (
        <Notice tone="info" title="Reels aren’t available yet">
          Beevo turns Reels on only after the full comment → private reply flow has been verified end to end with Instagram’s official API. Until then, Reels on @{account.username} are shown but can’t be selected. Posts work today.
        </Notice>
      ) : null}

      {selectedId && selectedProblem ? (
        <Notice tone="warning" title="The post you chose can’t be used" live>{issueCopy[selectedProblem]}</Notice>
      ) : null}
      {selectedId && check?.mediaId === selectedId && check.status === "error" ? (
        <ExplainedNotice error={{ ...check.error, title: "Couldn’t check this post with Instagram" }} retry={<button type="button" onClick={onRecheck} className="inline-flex h-9 items-center rounded-full bg-white px-4 text-[0.85rem] font-semibold text-ink-950 ring-1 ring-black/10">Check again</button>} />
      ) : null}

      {selected && !selectedInList && list.status !== "loading" ? (
        <div className="grid gap-2">
          <p className="text-[0.8rem] font-semibold text-ink-500">Currently selected</p>
          <MediaOption m={selected} selected onSelect={onSelect} reelsHidden={reelsHidden} disabled={locked} />
        </div>
      ) : null}

      <div className="flex flex-wrap items-center justify-between gap-3">
        <label className="inline-flex cursor-pointer items-center gap-2 text-[0.85rem] font-medium text-ink-700">
          <input type="checkbox" checked={eligibleOnly} onChange={(e) => setEligibleOnly(e.target.checked)} className="size-4 rounded border-line-strong accent-violet-700" />
          Show eligible posts only
        </label>
        <button type="button" onClick={resync} disabled={refreshing || list.status === "loading"} className="inline-flex h-9 items-center gap-1.5 rounded-full px-3 text-[0.85rem] font-semibold text-violet-800 hover:bg-lavender-50 disabled:opacity-60">
          {refreshing ? <Spinner /> : null}{refreshing ? "Refreshing…" : "Refresh from Instagram"}
        </button>
      </div>

      {list.status === "loading" && !list.items.length ? (
        <div role="status" aria-label="Loading posts" className="grid grid-cols-[minmax(0,1fr)] gap-2.5 sm:grid-cols-2 2xl:grid-cols-3">
          {Array.from({ length: 6 }).map((_, i) => <div key={i} className="h-[104px] animate-pulse rounded-2xl bg-lavender-100/80 motion-reduce:animate-none" />)}
        </div>
      ) : list.status === "error" && !list.items.length && list.error ? (
        <ExplainedNotice error={list.error} retry={<button type="button" onClick={retry} className="inline-flex h-9 items-center rounded-full bg-white px-4 text-[0.85rem] font-semibold text-ink-950 ring-1 ring-black/10">Try again</button>} />
      ) : list.status === "ready" && !list.items.length ? (
        <Notice tone="info" title={`No posts found on @${account.username}`}>Publish a post on Instagram, then choose “Refresh from Instagram”.</Notice>
      ) : (
        <>
          {items.length === 0 ? <Notice tone="info" title="No eligible posts in this list">Turn off “Show eligible posts only”, load more posts, or publish a post on Instagram.</Notice> : null}
          <fieldset aria-describedby={error ? "media-error" : undefined} disabled={locked}>
            <legend className="sr-only">Post</legend>
            <ul className="grid grid-cols-[minmax(0,1fr)] gap-2.5 sm:grid-cols-2 2xl:grid-cols-3">
              {items.map((m) => (
                <li key={m.id} className="min-w-0"><MediaOption m={m} selected={m.id === selectedId} onSelect={onSelect} reelsHidden={reelsHidden} /></li>
              ))}
            </ul>
          </fieldset>
          {list.status === "error" && list.error ? <ExplainedNotice error={list.error} retry={<button type="button" onClick={retry} className="inline-flex h-9 items-center rounded-full bg-white px-4 text-[0.85rem] font-semibold text-ink-950 ring-1 ring-black/10">Try again</button>} /> : null}
          {list.next ? (
            <button type="button" onClick={more} disabled={list.status === "loading"} className={cn(secondaryBtn, "w-full sm:w-fit")}>
              {list.status === "loading" ? <Spinner /> : null}{list.status === "loading" ? "Loading…" : "Load more posts"}
            </button>
          ) : null}
        </>
      )}
      {error ? <p id="media-error" className="text-[0.85rem] font-medium text-coral-600">{error}</p> : null}
    </div>
  );
}

function MediaOption({ m, selected, onSelect, reelsHidden, disabled }: { m: InstagramMedia; selected: boolean; onSelect: (m: InstagramMedia) => void; reelsHidden: boolean; disabled?: boolean }) {
  const problem = mediaProblem(m);
  const blocked = Boolean(problem) || disabled;
  const id = `media-${m.id}`;
  const why = problem === "reels_not_supported" ? (reelsHidden ? "Reels not available yet" : "Reel not available")
    : problem === "media_unavailable" ? "No longer available"
    : problem === "comments_disabled" ? "Comments turned off"
    : problem ? "Not supported" : null;
  const cap = m.caption?.trim().replace(/\s+/g, " ");
  return (
    <div className={cn("relative flex h-full gap-3 rounded-2xl border p-2.5 transition-colors", selected ? "border-violet-600 bg-lavender-50 ring-2 ring-violet-600/15" : problem ? "border-line bg-mist" : "border-line-strong bg-white hover:border-violet-400")}>
      <input
        type="radio"
        name="media"
        id={id}
        checked={selected}
        disabled={blocked && !selected}
        onChange={() => onSelect(m)}
        aria-describedby={`${id}-meta`}
        className="absolute inset-0 z-10 size-full cursor-pointer appearance-none rounded-2xl opacity-0 focus-visible:opacity-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-violet-600 disabled:cursor-not-allowed"
      />
      <span className={cn("relative grid size-20 shrink-0 place-items-center overflow-hidden rounded-xl bg-[linear-gradient(135deg,#eee8ff,#f9e9fb)] text-violet-700 ring-1 ring-lavender-200", problem && "opacity-60")}>
        {m.thumbnailUrl ? <Image src={m.thumbnailUrl} alt="" fill sizes="80px" unoptimized className="object-cover" /> : m.type === "video" || m.type === "reel" ? <IconPlay className="size-5" aria-hidden="true" /> : <IconGrid className="size-5" aria-hidden="true" />}
        {selected ? <span className="absolute right-1 top-1 grid size-6 place-items-center rounded-full bg-violet-700 text-white ring-2 ring-white"><IconCheck className="size-3.5" strokeWidth={2.6} aria-hidden="true" /></span> : null}
      </span>
      <span className="min-w-0 flex-1">
        <label htmlFor={id} className="block text-[0.75rem] font-semibold text-ink-500">
          {mediaTypeLabel[m.type]} · {fmtDate(m.postedAt)}
          {selected ? <span className="sr-only"> (selected)</span> : null}
        </label>
        <span id={`${id}-meta`} className="block">
          <span className={cn("line-clamp-2 text-[0.85rem] leading-snug [overflow-wrap:anywhere]", problem ? "text-ink-500" : "text-ink-950")}>{cap || "No caption"}</span>
          <span className={cn("mt-1 inline-flex items-center gap-1 text-[0.75rem] font-semibold", problem ? "text-[#7a5200]" : "text-mint-700")}>
            <span className={cn("size-1.5 rounded-full", problem ? "bg-honey-500" : "bg-mint-500")} aria-hidden="true" />
            {why ?? "Eligible"}
          </span>
        </span>
      </span>
    </div>
  );
}
