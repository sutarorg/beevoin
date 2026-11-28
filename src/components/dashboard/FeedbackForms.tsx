"use client";

import { useActionState, useId, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { setTestimonialConsent, submitTestimonial } from "@/app/actions/admin";
import { CONSENT_TEXT, type FeedbackField } from "@/lib/admin/consent";
import type { FormState } from "@/lib/api/types";
import type { Explained } from "@/lib/dashboard/errors";
import { CheckboxField, FormStatus, SubmitButton, TextField, TextareaField, useClientValidation } from "@/components/forms/fields";
import { ConfirmDialog } from "./ConfirmDialog";
import { ExplainedNotice, Notice, dangerOutlineBtn, secondaryBtn } from "./ui";
import { cn } from "@/lib/cn";

function MaterialQuestion({ name, value, onChange, details, onDetails, error, detailsError }: { name: string; value: string; onChange: (v: string) => void; details: string; onDetails: (v: string) => void; error?: string; detailsError?: string }) {
  const uid = useId();
  return (
    <fieldset className="grid gap-2" aria-describedby={error ? `${uid}-err` : `${uid}-hint`}>
      <legend className="text-[0.875rem] font-semibold text-ink-950">Did you receive anything from Beevo for this feedback?</legend>
      <p id={`${uid}-hint`} className="text-[0.8125rem] text-ink-500">For example a discount, free months, payment or a gift. If yes, it’s shown next to your feedback, as Indian advertising rules require.</p>
      <div className="flex flex-wrap gap-x-6 gap-y-2">
        {[
          { v: "no", l: "No, nothing" },
          { v: "yes", l: "Yes" },
        ].map((o) => (
          <label key={o.v} className="flex min-h-11 cursor-pointer items-center gap-2.5 text-[0.9rem] text-ink-800">
            <input type="radio" name={name} value={o.v} checked={value === o.v} onChange={() => onChange(o.v)} className="size-4.5 accent-violet-700" />
            {o.l}
          </label>
        ))}
      </div>
      {error ? <p id={`${uid}-err`} className="text-[0.825rem] font-medium text-coral-600">{error}</p> : null}
      {value === "yes" ? (
        <TextField label="What did you receive?" name={`${name}Details`} value={details} onChange={(e) => onDetails(e.target.value)} maxLength={200} error={detailsError} />
      ) : null}
    </fieldset>
  );
}

/* ───────── Submit new feedback ───────── */
export function FeedbackForm() {
  const [round, setRound] = useState(0);
  return <FeedbackFormRound key={round} onAnother={() => setRound((r) => r + 1)} />;
}

function FeedbackFormRound({ onAnother }: { onAnother: () => void }) {
  const [state, action] = useActionState<FormState<FeedbackField>, FormData>(submitTestimonial, { status: "idle" });
  const [material, setMaterial] = useState("");
  const [details, setDetails] = useState("");
  const [hasPhoto, setHasPhoto] = useState(false);
  const { clientErrors, onSubmit, clear } = useClientValidation<FeedbackField>((fd) => {
    const t = String(fd.get("text") ?? "").trim();
    const n = String(fd.get("publicName") ?? "").trim();
    const e: Partial<Record<FeedbackField, string>> = {};
    if (t.length < 20) e.text = "Write at least 20 characters about your own experience.";
    else if (t.length > 600) e.text = "Keep it under 600 characters.";
    if (n.length < 2 || n.length > 60) e.publicName = "Enter how your name should appear (2–60 characters).";
    const mc = String(fd.get("materialConnection") ?? "");
    if (mc !== "yes" && mc !== "no") e.materialConnection = "Choose an answer.";
    if (mc === "yes" && String(fd.get("materialConnectionDetails") ?? "").trim().length < 3) e.materialDetails = "Say what you received.";
    const photo = fd.get("portrait");
    if (photo instanceof File && photo.size > 0 && !fd.get("portraitRights")) e.portraitRights = "Confirm this is a real photo of you that you can share.";
    if (!fd.get("consent")) e.consent = "Your permission is required before Beevo can review this for publication.";
    return e;
  });
  const server = state.status === "error" ? state.fieldErrors ?? {} : {};
  const values = state.status === "error" ? state.values ?? {} : {};
  const err = (k: FeedbackField) => clientErrors[k] ?? server[k];

  if (state.status === "success") {
    return (
      <div className="grid gap-3">
        <FormStatus state={state} />
        <button type="button" className={cn(secondaryBtn, "w-fit")} onClick={onAnother}>
          Share more feedback
        </button>
      </div>
    );
  }

  return (
    <form action={action} onSubmit={onSubmit} noValidate className="grid max-w-2xl gap-5">
      <TextareaField label="Your experience with Beevo" name="text" maxLength={600} defaultValue={values.text} error={err("text")} onInput={() => clear("text")} hint="In your own words, 20–600 characters. It’s published exactly as written, or not at all — we never edit it." />
      <div className="grid gap-4 sm:grid-cols-2">
        <TextField label="Name to show" name="publicName" maxLength={60} autoComplete="name" defaultValue={values.publicName} error={err("publicName")} onInput={() => clear("publicName")} />
        <TextField label="Role or business" name="publicRole" maxLength={80} optional defaultValue={values.publicRole} error={err("publicRole")} hint="E.g. “Founder, Studio Name”." />
      </div>
      <MaterialQuestion
        name="materialConnection"
        value={material}
        onChange={(v) => { setMaterial(v); clear("materialConnection"); }}
        details={details}
        onDetails={(v) => { setDetails(v); clear("materialDetails"); }}
        error={err("materialConnection")}
        detailsError={err("materialDetails")}
      />
      {/* The server action reads `materialDetails`; mirror the visible field into it. */}
      <input type="hidden" name="materialDetails" value={material === "yes" ? details : ""} />
      <div className="grid gap-3 rounded-2xl border border-line p-4">
        <TextField label="Your photo" name="portrait" type="file" accept="image/png,image/jpeg,image/webp" optional error={err("portrait")} onChange={(e) => setHasPhoto(Boolean(e.target.files?.length))} hint="A real photo of you. PNG, JPEG or WebP up to 2 MB. Leave empty to appear without a photo." className="h-auto py-2.5" />
        {hasPhoto ? <CheckboxField name="portraitRights" error={err("portraitRights")}>This is a real photo of me and I have the right to let Beevo show it with my feedback.</CheckboxField> : null}
      </div>
      <div className="rounded-2xl bg-lavender-50 p-4 ring-1 ring-inset ring-lavender-200">
        <CheckboxField name="consent" error={err("consent")}>{CONSENT_TEXT}</CheckboxField>
      </div>
      <FormStatus state={state} />
      <SubmitButton pendingLabel="Sending…" className="h-11 sm:w-fit sm:px-6">Send for review</SubmitButton>
    </form>
  );
}

/* ───────── Give / withdraw consent on an existing record ───────── */
export function ConsentControls({ id, canGive, canWithdraw, giveLabel }: { id: string; canGive: boolean; canWithdraw: boolean; giveLabel: string }) {
  const router = useRouter();
  const [mode, setMode] = useState<"give" | "withdraw" | null>(null);
  const [material, setMaterial] = useState("");
  const [details, setDetails] = useState("");
  const [agree, setAgree] = useState(false);
  const [fieldErr, setFieldErr] = useState<Partial<Record<string, string>>>({});
  const [error, setError] = useState<Explained | null>(null);
  const [done, setDone] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const busy = useRef(false);
  const uid = useId();

  function open(m: "give" | "withdraw") {
    setMode(m);
    setMaterial("");
    setDetails("");
    setAgree(false);
    setFieldErr({});
    setError(null);
    setDone(null);
  }

  function clearErr(k: string) {
    setFieldErr((f) => {
      if (!(k in f)) return f;
      const next = { ...f };
      delete next[k];
      return next;
    });
  }

  function confirm() {
    if (!mode || busy.current) return;
    if (mode === "give") {
      const fe: Record<string, string> = {};
      if (material !== "yes" && material !== "no") fe.materialConnection = "Choose an answer.";
      if (material === "yes" && details.trim().length < 3) fe.materialDetails = "Say what you received.";
      if (!agree) fe.consent = "Tick the box to give permission.";
      setFieldErr(fe);
      if (Object.keys(fe).length) return;
    }
    busy.current = true;
    const m = mode;
    start(async () => {
      try {
        const r = await setTestimonialConsent(id, m, m === "give" ? { received: material === "yes", details } : undefined);
        if (r.ok) {
          setMode(null);
          setDone(r.message ?? "Saved.");
          router.refresh();
        } else {
          setError(r.error);
          if (r.fieldErrors) setFieldErr(r.fieldErrors);
        }
      } catch {
        setError({ title: "We couldn’t confirm that", message: "The connection dropped. Reload the page to check your consent status.", tone: "pending", retry: true });
      } finally {
        busy.current = false;
      }
    });
  }

  if (!canGive && !canWithdraw) return null;
  return (
    <div className="grid gap-2">
      <div className="flex flex-wrap gap-2">
        {canGive ? <button type="button" className={cn(secondaryBtn, "h-9 text-[0.82rem]")} onClick={() => open("give")} disabled={pending}>{giveLabel}</button> : null}
        {canWithdraw ? <button type="button" className={cn(dangerOutlineBtn, "h-9 text-[0.82rem]")} onClick={() => open("withdraw")} disabled={pending}>Withdraw permission</button> : null}
      </div>
      {done ? <Notice tone="success" title="Saved" live>{done}</Notice> : null}
      <ConfirmDialog
        open={mode !== null}
        title={mode === "withdraw" ? "Withdraw your permission?" : "Give permission to publish?"}
        confirmLabel={mode === "withdraw" ? "Withdraw permission" : "Give permission"}
        pendingLabel="Saving…"
        tone={mode === "withdraw" ? "danger" : "primary"}
        pending={pending}
        onCancel={() => setMode(null)}
        onConfirm={confirm}
        error={error ? <ExplainedNotice error={error} /> : null}
      >
        {mode === "withdraw" ? (
          <p className="text-[0.9rem] text-ink-700">Beevo will stop using this feedback. If it’s on the website, it’s taken down. You can give permission again later.</p>
        ) : (
          <div className="grid gap-4">
            <MaterialQuestion
              name={`${uid}-mc`}
              value={material}
              onChange={(v) => { setMaterial(v); clearErr("materialConnection"); }}
              details={details}
              onDetails={(v) => { setDetails(v); clearErr("materialDetails"); }}
              error={fieldErr.materialConnection}
              detailsError={fieldErr.materialDetails}
            />
            <div className="grid gap-1.5 rounded-2xl bg-lavender-50 p-4 ring-1 ring-inset ring-lavender-200">
              <label className="flex items-start gap-3 text-[0.875rem] leading-relaxed text-ink-700">
                <input type="checkbox" checked={agree} onChange={(e) => { setAgree(e.target.checked); clearErr("consent"); }} aria-invalid={fieldErr.consent ? true : undefined} className="mt-0.5 size-5 shrink-0 accent-violet-700" />
                <span>{CONSENT_TEXT}</span>
              </label>
              {fieldErr.consent ? <p className="pl-8 text-[0.825rem] font-medium text-coral-600">{fieldErr.consent}</p> : null}
            </div>
          </div>
        )}
      </ConfirmDialog>
    </div>
  );
}
