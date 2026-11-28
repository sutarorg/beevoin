"use client";

import dynamic from "next/dynamic";
import { useRouter } from "next/navigation";
import type { ComponentProps } from "react";
import type { StepId } from "@/lib/automation/validate";
import type { BuilderEnv } from "./types";

/**
 * The builder restores progress from sessionStorage, so it renders on the client only (no hydration mismatch).
 * The skeleton reserves the layout to avoid a jump.
 */
const Builder = dynamic(() => import("./AutomationBuilder").then((m) => m.AutomationBuilder), {
  ssr: false,
  loading: () => <BuilderSkeleton />,
});

type Connect = ComponentProps<typeof Builder>["connect"];

export function CreateBuilder({ env, connect }: { env: BuilderEnv; connect: Connect }) {
  return <Builder env={env} connect={connect} />;
}

export function EditBuilder({ env, connect, startStep }: { env: BuilderEnv; connect: Connect; startStep?: StepId }) {
  const router = useRouter();
  const id = env.automation!.id;
  return (
    <Builder
      env={env}
      connect={connect}
      startStep={startStep}
      onExit={() => router.push(`/dashboard/automations/${id}`)}
      onSaved={() => {
        router.push(`/dashboard/automations/${id}?saved=1`);
        router.refresh();
      }}
    />
  );
}

export function BuilderSkeleton() {
  return (
    <div className="grid gap-5" role="status" aria-label="Loading the automation builder">
      <div className="grid gap-2">
        <div className="h-4 w-28 animate-pulse rounded bg-lavender-100 motion-reduce:animate-none" />
        <div className="h-8 w-64 max-w-full animate-pulse rounded-lg bg-lavender-100 motion-reduce:animate-none" />
      </div>
      <div className="h-14 animate-pulse rounded-2xl bg-lavender-50 motion-reduce:animate-none" />
      <div className="grid grid-cols-[minmax(0,1fr)] gap-6 xl:grid-cols-[minmax(0,1fr)_340px]">
        <div className="h-[420px] animate-pulse rounded-3xl bg-lavender-50 motion-reduce:animate-none" />
        <div className="hidden h-[420px] animate-pulse rounded-3xl bg-lavender-50 motion-reduce:animate-none xl:block" />
      </div>
    </div>
  );
}
