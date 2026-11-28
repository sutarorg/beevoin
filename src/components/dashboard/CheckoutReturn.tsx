"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { checkCheckout } from "@/app/actions/dashboard";
import type { CheckoutStatus } from "@/lib/api/dashboard-contracts";
import type { Explained } from "@/lib/dashboard/errors";
import { getPlan } from "@/content/pricing";
import { ExplainedNotice, Notice } from "./ui";
import { Spinner } from "./ConfirmDialog";

const INTERVAL_MS = 3000;
const MAX_TRIES = 20; // ~1 minute, then the customer can keep checking manually

/**
 * After returning from Dodo checkout, the browser redirect proves nothing. We poll the backend, which only
 * reports `succeeded` once Dodo's signed webhook has been verified.
 */
export function CheckoutReturn({ checkoutId }: { checkoutId: string }) {
  const router = useRouter();
  const [state, setState] = useState<{ status: CheckoutStatus["status"] | "timeout"; plan?: string; error?: Explained }>({ status: "pending" });
  const [round, setRound] = useState(0);

  useEffect(() => {
    let tries = 0;
    let timer: ReturnType<typeof setTimeout>;
    let stopped = false;
    const tick = async () => {
      tries += 1;
      const r = await checkCheckout(checkoutId);
      if (stopped) return;
      if (!r.ok) {
        setState({ status: "pending", error: r.error });
      } else if (r.data.status !== "pending") {
        setState({ status: r.data.status, plan: r.data.subscription ? getPlan(r.data.subscription.plan)?.name : undefined });
        router.refresh();
        return;
      }
      if (tries >= MAX_TRIES) {
        setState((s) => ({ ...s, status: "timeout" }));
        return;
      }
      timer = setTimeout(tick, INTERVAL_MS);
    };
    timer = setTimeout(tick, 600);
    return () => {
      stopped = true;
      clearTimeout(timer);
    };
  }, [checkoutId, round, router]);

  const clear = <Link href="/dashboard/billing" className="inline-flex h-9 items-center rounded-full bg-white px-4 text-[0.85rem] font-semibold text-ink-950 ring-1 ring-black/10">Dismiss</Link>;

  if (state.status === "succeeded")
    return <Notice tone="success" live title={`Payment confirmed${state.plan ? ` — your ${state.plan} plan is active` : ""}`} action={clear}>Our payment provider has confirmed the payment. Receipts appear in payment history once the provider issues them.</Notice>;
  if (state.status === "failed")
    return <Notice tone="error" live title="Payment didn’t go through" action={clear}>Your payment provider reported that the payment failed. You haven’t been charged for a new plan. You can try checkout again below.</Notice>;
  if (state.status === "expired" || state.status === "cancelled")
    return <Notice tone="info" live title="Checkout wasn’t completed" action={clear}>No payment was taken. Choose a plan below whenever you’re ready.</Notice>;
  if (state.status === "timeout")
    return (
      <Notice
        tone="pending"
        live
        title="Still waiting for payment confirmation"
        action={<button type="button" onClick={() => (setState({ status: "pending" }), setRound((n) => n + 1))} className="inline-flex h-9 items-center rounded-full bg-white px-4 text-[0.85rem] font-semibold text-ink-950 ring-1 ring-black/10">Check again</button>}
      >
        Confirmation can take a few minutes. Your plan activates automatically when the payment is confirmed — there’s no need to pay again.
      </Notice>
    );
  return (
    <div className="grid gap-3">
      <Notice tone="pending" live title="Confirming your payment…" action={<Spinner className="text-[#7a5200]" />}>
        We’re waiting for our payment provider to confirm it. Please don’t pay again.
      </Notice>
      {state.error ? <ExplainedNotice error={state.error} /> : null}
    </div>
  );
}
