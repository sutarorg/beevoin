"use client";

import Link from "next/link";
import { useEffect } from "react";
import { Card, primaryBtn, secondaryBtn } from "@/components/dashboard/ui";

/** Unexpected rendering errors. Expected API failures are handled inline on each page. */
export default function DashboardError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  useEffect(() => {
    console.error(error);
  }, [error]);
  return (
    <Card className="px-6 py-12 text-center">
      <h1 className="font-display text-[1.3rem] font-bold tracking-[-0.02em] text-ink-950">This page couldn’t be displayed</h1>
      <p className="mx-auto mt-2 max-w-md text-[0.925rem] leading-relaxed text-ink-700">Something unexpected went wrong while loading it. Nothing you saved has been lost.{error.digest ? ` Reference: ${error.digest}` : ""}</p>
      <div className="mt-6 flex flex-wrap justify-center gap-2">
        <button type="button" className={primaryBtn} onClick={reset}>Try again</button>
        <Link href="/dashboard" className={secondaryBtn}>Back to overview</Link>
      </div>
    </Card>
  );
}
