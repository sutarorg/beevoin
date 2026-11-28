"use client";

import Link from "next/link";
import { useActionState, useState } from "react";
import { login, signup, forgotPassword, resetPassword, resendConfirmation, type LoginField, type SignupField, type ForgotField, type ResetField, type ResendField } from "@/app/actions/auth";
import type { FormState } from "@/lib/api/types";
import * as v from "@/lib/api/validation";
import { plans, formatINR, getPlan, type BillingInterval, type PlanId } from "@/content/pricing";
import { cn } from "@/lib/cn";
import { CheckboxField, FormStatus, PasswordField, SubmitButton, TextField, useClientValidation } from "./fields";

const linkCls = "font-semibold text-violet-700 underline decoration-lavender-300 underline-offset-4 hover:decoration-violet-700";

export function LoginForm({ next }: { next?: string }) {
  const [state, action] = useActionState<FormState<LoginField>, FormData>(login, { status: "idle" });
  const { clientErrors, onSubmit, clear } = useClientValidation<LoginField>((fd) =>
    v.compact<LoginField>({ email: v.email(v.str(fd.get("email"))), password: fd.get("password") ? undefined : "Enter your password." }),
  );
  const server = state.status === "error" ? state.fieldErrors ?? {} : {};
  const values = state.status === "error" ? state.values ?? {} : {};
  const err = (f: LoginField) => clientErrors[f] ?? server[f];
  const unconfirmed = state.status === "error" && state.reason === "email_not_confirmed";
  return (
    <>
    <form action={action} onSubmit={onSubmit} noValidate className="grid gap-5">
      {next ? <input type="hidden" name="next" value={next} /> : null}
      <TextField label="Email" name="email" type="email" inputMode="email" autoComplete="email" required defaultValue={values.email} error={err("email")} onInput={() => clear("email")} />
      <PasswordField
        label="Password"
        name="password"
        autoComplete="current-password"
        required
        error={err("password")}
        onInput={() => clear("password")}
        labelAside={<Link href="/forgot-password" className="text-[0.8125rem] font-semibold text-violet-700 hover:underline">Forgot password?</Link>}
      />
      <FormStatus state={state} />
      <SubmitButton pendingLabel="Logging in…">Log in</SubmitButton>
      <p className="text-center text-[0.9rem] text-ink-700">
        New to Beevo? <Link href="/signup" className={linkCls}>Create an account</Link>
      </p>
    </form>
    {unconfirmed ? <ResendConfirmationForm email={values.email ?? ""} /> : null}
    </>
  );
}

/** B-010: a fresh confirmation link for an account whose link expired or never arrived. Separate form (no nesting). */
function ResendConfirmationForm({ email }: { email: string }) {
  const [state, action] = useActionState<FormState<ResendField>, FormData>(resendConfirmation, { status: "idle" });
  return (
    <form action={action} className="mt-4 grid gap-3 rounded-2xl border border-line bg-mist p-4" aria-label="Send a new confirmation link">
      <input type="hidden" name="email" value={email} />
      <p className="text-[0.9rem] leading-relaxed text-ink-700">
        Link expired or not in your inbox? We’ll send a new one to <strong className="[overflow-wrap:anywhere]">{email}</strong>.
      </p>
      <FormStatus state={state} />
      {state.status === "success" ? null : <SubmitButton pendingLabel="Sending…">Send a new confirmation link</SubmitButton>}
    </form>
  );
}

export function SignupForm({ initialPlan, initialBilling }: { initialPlan?: string; initialBilling?: string }) {
  const [state, action] = useActionState<FormState<SignupField>, FormData>(signup, { status: "idle" });
  const values = state.status === "error" ? state.values ?? {} : {};
  const [plan, setPlan] = useState<PlanId>((getPlan(values.plan ?? initialPlan)?.id ?? "growth") as PlanId);
  const [billing, setBilling] = useState<BillingInterval>((values.billing ?? initialBilling) === "annual" ? "annual" : "monthly");
  const { clientErrors, onSubmit, clear } = useClientValidation<SignupField>((fd) =>
    v.compact<SignupField>({
      name: v.name(v.str(fd.get("name"))),
      email: v.email(v.str(fd.get("email"))),
      password: v.password(typeof fd.get("password") === "string" ? (fd.get("password") as string) : ""),
      plan: undefined,
      billing: undefined,
      terms: fd.get("terms") ? undefined : "You need to accept the Terms of Service and Privacy Policy to continue.",
    }),
  );
  const server = state.status === "error" ? state.fieldErrors ?? {} : {};
  const err = (f: SignupField) => clientErrors[f] ?? server[f];
  const selected = getPlan(plan)!;
  if (state.status === "success")
    return (
      <div className="grid gap-5">
        <FormStatus state={state} />
        <p className="text-[0.9rem] leading-relaxed text-ink-700">Didn’t get it? Check your spam folder, or wait a minute and sign up again with the same email.</p>
        <Link href="/login" className={cn(linkCls, "text-center text-[0.9rem]")}>Back to log in</Link>
      </div>
    );
  const price = billing === "annual" ? selected.price.annual : selected.price.monthly;

  return (
    <form action={action} onSubmit={onSubmit} noValidate className="grid gap-5">
      <fieldset className="grid gap-3">
        <legend className="mb-1.5 text-[0.875rem] font-semibold text-ink-950">Plan</legend>
        <div className="grid grid-cols-3 gap-2">
          {plans.map((p) => (
            <label key={p.id} className={cn("relative flex cursor-pointer flex-col rounded-xl border px-3 py-2.5 transition-colors has-[:focus-visible]:ring-4 has-[:focus-visible]:ring-violet-600/20", plan === p.id ? "border-violet-600 bg-lavender-50" : "border-line-strong bg-white hover:border-lavender-300")}>
              <input type="radio" name="plan" value={p.id} checked={plan === p.id} onChange={() => setPlan(p.id)} className="sr-only" />
              <span className="text-[0.9rem] font-semibold text-ink-950">{p.name}</span>
              <span className="text-[0.78rem] text-ink-500">{formatINR(billing === "annual" ? p.price.annual : p.price.monthly)}/{billing === "annual" ? "yr" : "mo"}</span>
            </label>
          ))}
        </div>
        <div className="flex gap-2" role="radiogroup" aria-label="Billing">
          {(["monthly", "annual"] as const).map((b) => (
            <label key={b} className={cn("flex h-9 cursor-pointer items-center rounded-full px-3.5 text-[0.8125rem] font-semibold transition-colors has-[:focus-visible]:ring-4 has-[:focus-visible]:ring-violet-600/20", billing === b ? "bg-ink-950 text-white" : "bg-white text-ink-700 ring-1 ring-line-strong")}>
              <input type="radio" name="billing" value={b} checked={billing === b} onChange={() => setBilling(b)} className="sr-only" />
              {b === "monthly" ? "Monthly" : "Annual · 2 months free"}
            </label>
          ))}
        </div>
        <p className="text-[0.8125rem] text-ink-500">
          {selected.name}: {formatINR(price)} per {billing === "annual" ? "year" : "month"}. You’ll confirm payment before anything is charged. No free trial.
        </p>
      </fieldset>
      <TextField label="Name" name="name" autoComplete="name" required defaultValue={values.name} error={err("name")} onInput={() => clear("name")} />
      <TextField label="Email" name="email" type="email" inputMode="email" autoComplete="email" required defaultValue={values.email} error={err("email")} onInput={() => clear("email")} />
      <PasswordField label="Password" name="password" autoComplete="new-password" required error={err("password")} onInput={() => clear("password")} hint={`At least ${v.limits.password.min} characters, with a letter and a number.`} />
      <CheckboxField name="terms" error={err("terms")} defaultChecked={values.terms === "yes"}>
        I agree to the <Link href="/terms-of-service" className={linkCls}>Terms of Service</Link> and have read the{" "}
        <Link href="/privacy-policy" className={linkCls}>Privacy Policy</Link>.
      </CheckboxField>
      <FormStatus state={state} />
      <SubmitButton pendingLabel="Creating account…">Get Started</SubmitButton>
      <p className="text-center text-[0.9rem] text-ink-700">
        Already have an account? <Link href="/login" className={linkCls}>Log in</Link>
      </p>
    </form>
  );
}

export function ForgotPasswordForm() {
  const [state, action] = useActionState<FormState<ForgotField>, FormData>(forgotPassword, { status: "idle" });
  const { clientErrors, onSubmit, clear } = useClientValidation<ForgotField>((fd) => v.compact<ForgotField>({ email: v.email(v.str(fd.get("email"))) }));
  const server = state.status === "error" ? state.fieldErrors ?? {} : {};
  const values = state.status === "error" ? state.values ?? {} : {};
  if (state.status === "success")
    return (
      <div className="grid gap-5">
        <FormStatus state={state} />
        <Link href="/login" className={cn(linkCls, "text-center text-[0.9rem]")}>Back to log in</Link>
      </div>
    );
  return (
    <form action={action} onSubmit={onSubmit} noValidate className="grid gap-5">
      <TextField label="Email" name="email" type="email" inputMode="email" autoComplete="email" required defaultValue={values.email} error={clientErrors.email ?? server.email} onInput={() => clear("email")} />
      <FormStatus state={state} />
      <SubmitButton pendingLabel="Sending link…">Send reset link</SubmitButton>
      <p className="text-center text-[0.9rem] text-ink-700">
        Remembered it? <Link href="/login" className={linkCls}>Log in</Link>
      </p>
    </form>
  );
}

export function ResetPasswordForm() {
  const [state, action] = useActionState<FormState<ResetField>, FormData>(resetPassword, { status: "idle" });
  const { clientErrors, onSubmit, clear } = useClientValidation<ResetField>((fd) => {
    const p = typeof fd.get("password") === "string" ? (fd.get("password") as string) : "";
    return v.compact<ResetField>({ password: v.password(p), confirm: fd.get("confirm") === p ? undefined : "Passwords don’t match." });
  });
  const server = state.status === "error" ? state.fieldErrors ?? {} : {};
  if (state.status === "success")
    return (
      <div className="grid gap-5">
        <FormStatus state={state} />
        <Link href="/dashboard" className="inline-flex h-12 items-center justify-center rounded-full bg-violet-700 font-semibold text-white hover:bg-violet-800">Go to dashboard</Link>
      </div>
    );
  return (
    <form action={action} onSubmit={onSubmit} noValidate className="grid gap-5">
      <PasswordField label="New password" name="password" autoComplete="new-password" required error={clientErrors.password ?? server.password} onInput={() => clear("password")} hint={`At least ${v.limits.password.min} characters, with a letter and a number.`} />
      <PasswordField label="Confirm new password" name="confirm" autoComplete="new-password" required error={clientErrors.confirm ?? server.confirm} onInput={() => clear("confirm")} />
      <FormStatus state={state} />
      <SubmitButton pendingLabel="Updating…">Update password</SubmitButton>
    </form>
  );
}
