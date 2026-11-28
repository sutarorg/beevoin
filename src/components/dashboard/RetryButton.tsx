"use client";

import { useRouter } from "next/navigation";
import { useTransition } from "react";
import { Spinner } from "./ConfirmDialog";
import { secondaryBtn } from "./ui";

/** Re-fetches the current route's server data without a full reload. */
export function RetryButton({ label = "Try again" }: { label?: string }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  return (
    <button type="button" className={secondaryBtn} disabled={pending} onClick={() => start(() => router.refresh())}>
      {pending ? <Spinner /> : null}
      {pending ? "Refreshing…" : label}
    </button>
  );
}
