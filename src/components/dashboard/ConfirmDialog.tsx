"use client";

import { useEffect, useId, useRef, type ReactNode } from "react";
import { cn } from "@/lib/cn";
import { dangerBtn, primaryBtn, secondaryBtn } from "./ui";

/**
 * Native <dialog> rendered in the top layer: built-in focus containment, Esc to close, inert background.
 * Focus returns to the element that opened it.
 */
export function ConfirmDialog({
  open,
  title,
  children,
  confirmLabel,
  pendingLabel,
  tone = "danger",
  pending,
  error,
  onConfirm,
  onCancel,
  confirmDisabled,
}: {
  open: boolean;
  title: string;
  children?: ReactNode;
  confirmLabel: string;
  pendingLabel?: string;
  tone?: "danger" | "primary";
  pending?: boolean;
  error?: ReactNode;
  onConfirm: () => void;
  onCancel: () => void;
  confirmDisabled?: boolean;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  const descId = useId();
  const opener = useRef<Element | null>(null);

  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (open && !d.open) {
      opener.current = document.activeElement;
      d.showModal();
    } else if (!open && d.open) {
      d.close();
      if (opener.current instanceof HTMLElement) opener.current.focus();
    }
  }, [open]);

  return (
    <dialog
      ref={ref}
      aria-labelledby={titleId}
      aria-describedby={descId}
      onCancel={(e) => {
        e.preventDefault();
        if (!pending) onCancel();
      }}
      onClick={(e) => {
        if (e.target === ref.current && !pending) onCancel();
      }}
      className="m-auto w-[min(440px,calc(100vw-2rem))] max-h-[calc(100dvh-2rem)] overflow-auto rounded-[22px] border border-line bg-white p-0 text-ink-950 shadow-window backdrop:bg-night-950/45 backdrop:backdrop-blur-[2px] open:animate-[dlg_160ms_ease-out] motion-reduce:open:animate-none"
    >
      <div className="p-6">
        <h2 id={titleId} className="font-display text-[1.15rem] font-bold tracking-[-0.02em]">{title}</h2>
        <div id={descId} className="mt-2 text-[0.925rem] leading-relaxed text-ink-700">{children}</div>
        {error ? <div className="mt-4">{error}</div> : null}
        <div className="mt-6 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <button type="button" autoFocus className={secondaryBtn} onClick={onCancel} disabled={pending}>Cancel</button>
          <button type="button" className={cn(tone === "danger" ? dangerBtn : primaryBtn)} onClick={onConfirm} disabled={pending || confirmDisabled} aria-disabled={pending || confirmDisabled}>
            {pending ? <Spinner /> : null}
            {pending ? pendingLabel ?? "Working…" : confirmLabel}
          </button>
        </div>
      </div>
    </dialog>
  );
}

export function Spinner({ className }: { className?: string }) {
  return <span aria-hidden="true" className={cn("size-4 animate-spin rounded-full border-2 border-current/30 border-t-current motion-reduce:animate-[spin_1.6s_linear_infinite]", className)} />;
}
