"use client";

import { useId, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import type { EvidenceKind, TestimonialAction } from "@/lib/api/admin-contracts";
import type { Explained } from "@/lib/dashboard/errors";
import { addTestimonialEvidence, recordTestimonial, transitionTestimonial } from "@/app/actions/admin";
import { testimonialAction } from "@/lib/admin/labels";
import { ConfirmDialog, Spinner } from "@/components/dashboard/ConfirmDialog";
import { ExplainedNotice, Notice, dangerOutlineBtn, primaryBtn, secondaryBtn } from "@/components/dashboard/ui";
import { CheckboxField, SelectField, TextField, TextareaField } from "@/components/forms/fields";
import { cn } from "@/lib/cn";

const NOTE_REQUIRED: TestimonialAction[] = ["request_evidence", "request_consent", "reject", "unpublish"];
const lostConnection: Explained = { title: "We couldn’t confirm the result", message: "The connection dropped. Reload to see the testimonial’s current state before trying again.", tone: "pending", retry: true };

/* ───────── Moderation actions ───────── */
export function TestimonialActions({ id, version, actions, blocked }: { id: string; version: number; actions: TestimonialAction[]; blocked: Partial<Record<TestimonialAction, string>> }) {
  const router = useRouter();
  const [active, setActive] = useState<TestimonialAction | null>(null);
  const [note, setNote] = useState("");
  const [error, setError] = useState<Explained | null>(null);
  const [noteErr, setNoteErr] = useState<string | null>(null);
  const [done, setDone] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const key = useRef<string | null>(null);
  const busy = useRef(false);
  const uid = useId();

  if (actions.length === 0) return <p className="text-[0.85rem] text-ink-500">No moderation steps are available from this state.</p>;

  const needsNote = active ? NOTE_REQUIRED.includes(active) : false;
  const noteOk = !needsNote || note.trim().length >= 10;

  function open(a: TestimonialAction) {
    setActive(a);
    setNote("");
    setError(null);
    setNoteErr(null);
    setDone(null);
    key.current = crypto.randomUUID();
  }

  function confirm() {
    if (!active || busy.current) return;
    if (!noteOk) {
      setNoteErr("Write at least 10 characters.");
      return;
    }
    busy.current = true;
    setError(null);
    const a = active;
    start(async () => {
      try {
        const r = await transitionTestimonial(id, a, note, version, key.current ?? crypto.randomUUID());
        if (r.ok) {
          setActive(null);
          setDone(r.message ?? "Saved.");
          router.refresh();
        } else {
          setError(r.error);
          if (r.fieldErrors?.note) setNoteErr(r.fieldErrors.note);
        }
      } catch {
        setError(lostConnection);
      } finally {
        busy.current = false;
      }
    });
  }

  const meta = active ? testimonialAction[active] : null;
  return (
    <div className="grid gap-3">
      <div className="flex flex-wrap gap-2">
        {actions.map((a) => {
          const m = testimonialAction[a];
          const isBlocked = blocked[a] !== undefined;
          return (
            <button
              key={a}
              type="button"
              disabled={pending || isBlocked}
              aria-describedby={isBlocked ? `${uid}-blocked-${a}` : undefined}
              onClick={() => open(a)}
              className={cn(m.tone === "primary" ? primaryBtn : m.tone === "danger" ? dangerOutlineBtn : secondaryBtn, "h-9 text-[0.82rem]")}
            >
              {m.label}
            </button>
          );
        })}
      </div>
      {actions.filter((a) => blocked[a] !== undefined).map((a) => (
        <p key={a} id={`${uid}-blocked-${a}`} className="text-[0.78rem] text-ink-500">{`${testimonialAction[a].label} is unavailable: ${blocked[a]}.`}</p>
      ))}
      {done ? <Notice tone="success" title="Saved" live>{done}</Notice> : null}
      <ConfirmDialog
        open={active !== null}
        title={meta ? `${meta.label} this testimonial?` : ""}
        confirmLabel={meta?.label ?? "Confirm"}
        pendingLabel={meta?.pending}
        tone={meta?.tone === "danger" ? "danger" : "primary"}
        pending={pending}
        onCancel={() => setActive(null)}
        onConfirm={confirm}
        confirmDisabled={!noteOk}
        error={error ? <ExplainedNotice error={error} /> : null}
      >
        <div className="grid gap-3">
          <p className="text-[0.88rem] text-ink-700">
            {active === "publish"
              ? "It will appear on the Beevo website exactly as the customer wrote it, with the material-connection disclosure if one was declared. The backend re-checks every publication requirement."
              : active === "unpublish"
                ? "It will be removed from the website immediately. The record and its history are kept."
                : active === "reject"
                  ? "It won’t be published. The customer sees that it wasn’t selected; your note stays internal."
                  : active === "approve"
                    ? "Approval confirms the evidence is genuine. It doesn’t publish anything."
                    : "The customer sees your message in Settings → Feedback."}
          </p>
          <div className="grid gap-1.5">
            <label htmlFor={`${uid}-note`} className="text-[0.85rem] font-semibold text-ink-950">
              {meta?.noteLabel} {needsNote ? null : <span className="font-normal text-ink-500">(optional)</span>}
            </label>
            <textarea
              id={`${uid}-note`}
              value={note}
              onChange={(e) => {
                setNote(e.target.value);
                if (noteErr) setNoteErr(null);
              }}
              rows={3}
              maxLength={1000}
              aria-invalid={noteErr ? true : undefined}
              aria-describedby={`${uid}-note-hint`}
              className={cn("w-full rounded-xl border bg-white px-3 py-2 text-[0.9rem] text-ink-950 focus:outline-none focus:ring-4", noteErr ? "border-coral-600 focus:ring-coral-600/15" : "border-line-strong focus:border-violet-600 focus:ring-violet-600/15")}
            />
            <p id={`${uid}-note-hint`} className={cn("text-[0.78rem]", noteErr ? "font-semibold text-coral-600" : "text-ink-500")}>
              {noteErr ?? (needsNote ? "At least 10 characters. Stored in the audit log." : "Stored in the audit log.")}
            </p>
          </div>
        </div>
      </ConfirmDialog>
    </div>
  );
}

/* ───────── Add evidence ───────── */
const KINDS: { value: Exclude<EvidenceKind, "customer_account">; label: string }[] = [
  { value: "screenshot", label: "Screenshot" },
  { value: "document", label: "Document" },
  { value: "email", label: "Email" },
  { value: "note", label: "Reviewer note (no file)" },
];

export function EvidenceForm({ id, version }: { id: string; version: number }) {
  const router = useRouter();
  const formRef = useRef<HTMLFormElement>(null);
  const [errors, setErrors] = useState<Partial<Record<string, string>>>({});
  const [error, setError] = useState<Explained | null>(null);
  const [done, setDone] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const busy = useRef(false);

  function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (busy.current) return;
    const form = e.currentTarget;
    const fd = new FormData(form);
    busy.current = true;
    setError(null);
    setDone(null);
    start(async () => {
      try {
        const r = await addTestimonialEvidence(id, version, fd);
        if (r.ok) {
          setErrors({});
          setDone(r.message ?? "Evidence added.");
          form.reset();
          router.refresh();
        } else {
          setErrors(r.fieldErrors ?? {});
          setError(r.error);
          const first = r.fieldErrors ? Object.keys(r.fieldErrors)[0] : null;
          if (first) form.querySelector<HTMLElement>(`[name="${first}"]`)?.focus();
        }
      } catch {
        setError(lostConnection);
      } finally {
        busy.current = false;
      }
    });
  }

  return (
    <form ref={formRef} onSubmit={submit} noValidate className="grid gap-3" aria-label="Add evidence">
      <SelectField label="Evidence type" name="kind" options={KINDS} placeholder="Choose…" defaultValue="" error={errors.kind} />
      <TextareaField label="What it shows and where it came from" name="description" maxLength={500} rows={3} error={errors.description} hint="E.g. “Email from the account owner’s address, 12 Nov 2026, subject ‘Beevo feedback’.”" />
      <TextField label="File" name="file" type="file" accept="image/png,image/jpeg,image/webp,application/pdf" optional error={errors.file} hint="PNG, JPEG, WebP or PDF up to 5 MB. Required for screenshots and documents. Stored privately." className="h-auto py-2.5" />
      <button type="submit" className={cn(secondaryBtn, "justify-self-start")} disabled={pending}>
        {pending ? <Spinner /> : null}
        {pending ? "Uploading…" : "Add evidence"}
      </button>
      {error ? <div role="alert"><ExplainedNotice error={error} /></div> : null}
      {done ? <Notice tone="success" title="Evidence added" live>{done}</Notice> : null}
    </form>
  );
}

/* ───────── Admin intake ───────── */
export function IntakeForm({ defaultCustomerId }: { defaultCustomerId?: string }) {
  const router = useRouter();
  const [errors, setErrors] = useState<Partial<Record<string, string>>>({});
  const [error, setError] = useState<Explained | null>(null);
  const [pending, start] = useTransition();
  const busy = useRef(false);

  function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (busy.current) return;
    const form = e.currentTarget;
    const fd = new FormData(form);
    busy.current = true;
    setError(null);
    start(async () => {
      try {
        const r = await recordTestimonial(fd);
        if (r.ok) {
          router.replace(`/admin/testimonials?id=${encodeURIComponent(r.data.id)}`, { scroll: false });
        } else {
          setErrors(r.fieldErrors ?? {});
          setError(r.error);
          const first = r.fieldErrors ? Object.keys(r.fieldErrors)[0] : null;
          if (first) form.querySelector<HTMLElement>(`[name="${first}"]`)?.focus();
        }
      } catch {
        setError(lostConnection);
      } finally {
        busy.current = false;
      }
    });
  }

  return (
    <form onSubmit={submit} noValidate className="grid gap-4" aria-label="Record received feedback">
      <Notice tone="info" title="Only genuine feedback from a real customer">
        Copy the customer’s words exactly and attach where they came from. You can’t give consent for them: the record waits in “Consent required” until the customer approves it, and declares anything they received, in their dashboard.
      </Notice>
      <TextField label="Customer ID" name="customerId" defaultValue={defaultCustomerId} autoComplete="off" spellCheck={false} error={errors.customerId} hint="From the customer’s page in Customers." />
      <TextareaField label="Their words, exactly as received" name="text" maxLength={600} error={errors.text} hint="20–600 characters. Don’t correct, shorten or combine messages." />
      <div className="grid gap-4 sm:grid-cols-2">
        <TextField label="Public name" name="publicName" maxLength={60} error={errors.publicName} hint="As the customer asked to be named." />
        <TextField label="Public role" name="publicRole" maxLength={80} optional error={errors.publicRole} hint="E.g. “Founder, Studio Name”." />
      </div>
      <SelectField label="Source" name="evidenceKind" defaultValue="" placeholder="Choose…" error={errors.evidenceKind} options={[{ value: "email", label: "Email" }, { value: "screenshot", label: "Screenshot of a message" }, { value: "document", label: "Document" }]} />
      <TextareaField label="Source details" name="evidenceDescription" maxLength={500} rows={3} error={errors.evidenceDescription} hint="Sender address, date and subject or channel." />
      <TextField label="Original file" name="file" type="file" accept="image/png,image/jpeg,image/webp,application/pdf" error={errors.file} hint="Email export (PDF), screenshot or document. PNG, JPEG, WebP or PDF up to 5 MB." className="h-auto py-2.5" />
      <CheckboxField name="verbatim" error={errors.verbatim}>I copied the text exactly from the attached evidence and haven’t changed it.</CheckboxField>
      <button type="submit" className={cn(primaryBtn, "justify-self-start")} disabled={pending}>
        {pending ? <Spinner className="border-white/40 border-t-white" /> : null}
        {pending ? "Recording…" : "Record feedback"}
      </button>
      {error ? <div role="alert"><ExplainedNotice error={error} /></div> : null}
    </form>
  );
}
