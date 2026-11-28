"use client";

import { useId, useState, type InputHTMLAttributes, type ReactNode, type SelectHTMLAttributes, type TextareaHTMLAttributes } from "react";
import { useFormStatus } from "react-dom";
import { cn } from "@/lib/cn";
import { IconInfo, IconCheck } from "@/components/ui/Icons";
import type { FormState } from "@/lib/api/types";

const control =
  "block w-full rounded-xl border bg-white px-3.5 text-[0.95rem] text-ink-950 placeholder:text-ink-300 transition-[border-color,box-shadow] duration-150 focus:outline-none focus-visible:border-violet-600 focus-visible:ring-4 focus-visible:ring-violet-600/15 aria-[invalid=true]:border-coral-600 aria-[invalid=true]:focus-visible:ring-coral-600/15";

interface FieldShellProps {
  label: string;
  error?: string;
  hint?: ReactNode;
  optional?: boolean;
  children: (ids: { id: string; describedBy?: string; invalid: boolean }) => ReactNode;
  labelAside?: ReactNode;
}

export function FieldShell({ label, error, hint, optional, children, labelAside }: FieldShellProps) {
  const id = useId();
  const hintId = hint ? `${id}-hint` : undefined;
  const errId = error ? `${id}-err` : undefined;
  const describedBy = [errId, hintId].filter(Boolean).join(" ") || undefined;
  return (
    <div className="grid gap-1.5">
      <div className="flex items-baseline justify-between gap-3">
        <label htmlFor={id} className="text-[0.875rem] font-semibold text-ink-950">
          {label}
          {optional ? <span className="ml-1.5 font-normal text-ink-500">(optional)</span> : null}
        </label>
        {labelAside}
      </div>
      {children({ id, describedBy, invalid: Boolean(error) })}
      {error ? (
        <p id={errId} className="flex items-start gap-1.5 text-[0.825rem] font-medium text-coral-600">
          <IconInfo className="mt-px size-3.5 shrink-0" aria-hidden="true" />
          {error}
        </p>
      ) : null}
      {hint ? <p id={hintId} className="text-[0.8125rem] text-ink-500">{hint}</p> : null}
    </div>
  );
}

type Base = { label: string; error?: string; hint?: ReactNode; optional?: boolean; labelAside?: ReactNode };

export function TextField({ label, error, hint, optional, labelAside, className, ...rest }: Base & InputHTMLAttributes<HTMLInputElement>) {
  return (
    <FieldShell label={label} error={error} hint={hint} optional={optional} labelAside={labelAside}>
      {({ id, describedBy, invalid }) => (
        <input id={id} aria-describedby={describedBy} aria-invalid={invalid || undefined} className={cn(control, "h-12 border-line-strong", className)} {...rest} />
      )}
    </FieldShell>
  );
}

export function PasswordField({ label, error, hint, labelAside, ...rest }: Base & InputHTMLAttributes<HTMLInputElement>) {
  const [show, setShow] = useState(false);
  return (
    <FieldShell label={label} error={error} hint={hint} labelAside={labelAside}>
      {({ id, describedBy, invalid }) => (
        <div className="relative">
          <input id={id} type={show ? "text" : "password"} aria-describedby={describedBy} aria-invalid={invalid || undefined} className={cn(control, "h-12 border-line-strong pr-20")} {...rest} />
          <button
            type="button"
            onClick={() => setShow((s) => !s)}
            aria-pressed={show}
            aria-label={show ? `Hide ${label.toLowerCase()}` : `Show ${label.toLowerCase()}`}
            className="absolute right-1.5 top-1/2 h-9 -translate-y-1/2 rounded-lg px-3 text-[0.8125rem] font-semibold text-violet-700 hover:bg-lavender-50"
          >
            {show ? "Hide" : "Show"}
          </button>
        </div>
      )}
    </FieldShell>
  );
}

export function TextareaField({ label, error, hint, optional, ...rest }: Base & TextareaHTMLAttributes<HTMLTextAreaElement>) {
  return (
    <FieldShell label={label} error={error} hint={hint} optional={optional}>
      {({ id, describedBy, invalid }) => (
        <textarea id={id} aria-describedby={describedBy} aria-invalid={invalid || undefined} className={cn(control, "min-h-[140px] resize-y border-line-strong py-3 leading-relaxed")} {...rest} />
      )}
    </FieldShell>
  );
}

export function SelectField({ label, error, hint, optional, options, placeholder, ...rest }: Base & SelectHTMLAttributes<HTMLSelectElement> & { options: { value: string; label: string }[]; placeholder?: string }) {
  return (
    <FieldShell label={label} error={error} hint={hint} optional={optional}>
      {({ id, describedBy, invalid }) => (
        <div className="relative">
          <select id={id} aria-describedby={describedBy} aria-invalid={invalid || undefined} className={cn(control, "h-12 appearance-none border-line-strong pr-10")} {...rest}>
            {placeholder ? <option value="">{placeholder}</option> : null}
            {options.map((o) => (
              <option key={o.value} value={o.value}>{o.label}</option>
            ))}
          </select>
          <svg aria-hidden="true" viewBox="0 0 12 12" className="pointer-events-none absolute right-4 top-1/2 size-3 -translate-y-1/2 text-ink-500"><path d="M2.5 4.5 6 8l3.5-3.5" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" /></svg>
        </div>
      )}
    </FieldShell>
  );
}

export function CheckboxField({ name, error, children, defaultChecked }: { name: string; error?: string; children: ReactNode; defaultChecked?: boolean }) {
  const id = useId();
  return (
    <div className="grid gap-1.5">
      <div className="flex items-start gap-3">
        <input
          id={id}
          name={name}
          type="checkbox"
          value="yes"
          defaultChecked={defaultChecked}
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? `${id}-err` : undefined}
          className="mt-0.5 size-5 shrink-0 cursor-pointer rounded-md border-line-strong accent-violet-700"
        />
        <label htmlFor={id} className="text-[0.875rem] leading-relaxed text-ink-700">{children}</label>
      </div>
      {error ? <p id={`${id}-err`} className="flex items-start gap-1.5 pl-8 text-[0.825rem] font-medium text-coral-600"><IconInfo className="mt-px size-3.5 shrink-0" aria-hidden="true" />{error}</p> : null}
    </div>
  );
}

export function SubmitButton({ children, pendingLabel, className, disabled = false }: { children: ReactNode; pendingLabel: string; className?: string; disabled?: boolean }) {
  const { pending } = useFormStatus();
  return (
    <button
      type="submit"
      disabled={pending || disabled}
      aria-disabled={pending || disabled}
      className={cn(
        "relative inline-flex h-12 w-full items-center justify-center gap-2 rounded-full bg-violet-700 px-6 text-[0.95rem] font-semibold text-white shadow-[0_1px_0_rgb(255_255_255/0.25)_inset,0_10px_24px_-10px_rgb(91_54_242/0.7)] transition-colors hover:bg-violet-800 disabled:cursor-not-allowed disabled:opacity-70",
        className,
      )}
    >
      {pending ? (
        <>
          <span aria-hidden="true" className="size-4 animate-spin rounded-full border-2 border-white/40 border-t-white" />
          {pendingLabel}
        </>
      ) : (
        children
      )}
    </button>
  );
}

/** Announces the outcome of a submission. Never shows success unless the server confirmed it. */
export function FormStatus({ state, id }: { state: FormState; id?: string }) {
  if (state.status === "idle") return <div id={id} role="status" aria-live="polite" className="sr-only" />;
  if (state.status === "success")
    return (
      <div id={id} role="status" aria-live="polite" className="flex items-start gap-3 rounded-2xl border border-mint-500/40 bg-mint-50 p-4 text-[0.9rem] text-mint-700">
        <IconCheck className="mt-0.5 size-4 shrink-0" strokeWidth={2.4} />
        <p>{state.message}</p>
      </div>
    );
  const pendingService = state.code === "not_configured";
  return (
    <div
      id={id}
      role="alert"
      className={cn(
        "flex items-start gap-3 rounded-2xl border p-4 text-[0.9rem]",
        pendingService ? "border-honey-400/60 bg-[#fff8e6] text-[#6b4a00]" : "border-coral-600/30 bg-coral-50 text-coral-600",
      )}
    >
      <IconInfo className="mt-0.5 size-4 shrink-0" />
      <div>
        <p className="font-semibold">{pendingService ? "Service not connected yet" : state.code === "validation" ? "Check the form" : "Couldn’t complete that"}</p>
        <p className="mt-0.5">{state.message}</p>
      </div>
    </div>
  );
}

/** Client-side pre-validation: blocks submit, shows inline errors and focuses the first invalid field. */
export function useClientValidation<F extends string>(validate: (fd: FormData) => Partial<Record<F, string>>) {
  const [clientErrors, setClientErrors] = useState<Partial<Record<F, string>>>({});
  function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    const form = e.currentTarget;
    const errs = validate(new FormData(form));
    const keys = Object.keys(errs).filter((k) => errs[k as F]);
    setClientErrors(errs);
    if (keys.length) {
      e.preventDefault();
      const el = form.querySelector<HTMLElement>(`[name="${keys[0]}"]`);
      el?.focus();
    }
  }
  function clear(field: F) {
    setClientErrors((prev) => (prev[field] ? { ...prev, [field]: undefined } : prev));
  }
  return { clientErrors, onSubmit, clear };
}
