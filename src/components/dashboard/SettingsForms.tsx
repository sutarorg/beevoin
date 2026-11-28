"use client";

import { useActionState, useState } from "react";
import {
  changePassword, requestAccountDeletion, sendReauthCode, submitSupportTicket, updateProfile,
  type DeletionField, type PasswordField as PwField, type ProfileField, type TicketField,
} from "@/app/actions/dashboard";
import type { FormState } from "@/lib/api/types";
import * as v from "@/lib/api/validation";
import { FormStatus, PasswordField, SelectField, SubmitButton, TextField, TextareaField, useClientValidation } from "@/components/forms/fields";
import { ActionButton } from "./ActionButton";
import { secondaryBtn } from "./ui";

const submitCls = "sm:w-fit sm:px-6 h-11";

/* ───────── Profile ───────── */
export function ProfileForm({ name }: { name: string | null }) {
  const [state, action] = useActionState<FormState<ProfileField>, FormData>(updateProfile, { status: "idle" });
  const { clientErrors, onSubmit, clear } = useClientValidation<ProfileField>((fd) => v.compact<ProfileField>({ name: v.name(v.str(fd.get("name"))) }));
  const server = state.status === "error" ? state.fieldErrors ?? {} : {};
  const values = state.status === "error" ? state.values ?? {} : {};
  return (
    <form action={action} onSubmit={onSubmit} noValidate className="grid max-w-md gap-4">
      <TextField label="Full name" name="name" autoComplete="name" required defaultValue={values.name ?? name ?? ""} error={clientErrors.name ?? server.name} onInput={() => clear("name")} />
      <FormStatus state={state} />
      <SubmitButton pendingLabel="Saving…" className={submitCls}>Save profile</SubmitButton>
    </form>
  );
}

/* ───────── Password (Supabase Auth, with re-authentication when required) ───────── */
export function ChangePasswordForm() {
  const [state, action] = useActionState<FormState<PwField>, FormData>(changePassword, { status: "idle" });
  const [formKey, setFormKey] = useState(0);
  const { clientErrors, onSubmit, clear } = useClientValidation<PwField>((fd) => {
    const p = typeof fd.get("password") === "string" ? (fd.get("password") as string) : "";
    return v.compact<PwField>({ password: v.password(p), confirm: fd.get("confirm") === p ? undefined : "Passwords don’t match.", nonce: undefined });
  });
  const server = state.status === "error" ? state.fieldErrors ?? {} : {};
  const needsCode = state.status === "error" && Boolean(server.nonce);
  return (
    <form key={formKey} action={action} onSubmit={onSubmit} noValidate className="grid max-w-md gap-4">
      <PasswordField label="New password" name="password" autoComplete="new-password" required error={clientErrors.password ?? server.password} onInput={() => clear("password")} hint={`At least ${v.limits.password.min} characters, with a letter and a number.`} />
      <PasswordField label="Confirm new password" name="confirm" autoComplete="new-password" required error={clientErrors.confirm ?? server.confirm} onInput={() => clear("confirm")} />
      {needsCode ? (
        <div className="grid gap-3 rounded-2xl border border-lavender-200 bg-lavender-50 p-4">
          <ActionButton action={sendReauthCode} pendingLabel="Sending…" className={`${secondaryBtn} w-fit`} successMessage="Verification code sent.">Send code to my email</ActionButton>
          <TextField label="Verification code" name="nonce" inputMode="numeric" autoComplete="one-time-code" error={server.nonce} />
        </div>
      ) : null}
      <FormStatus state={state} />
      <div className="flex flex-wrap gap-2">
        <SubmitButton pendingLabel="Updating…" className={submitCls}>Update password</SubmitButton>
        {state.status === "success" ? <button type="button" className={secondaryBtn} onClick={() => setFormKey((k) => k + 1)}>Clear form</button> : null}
      </div>
    </form>
  );
}

/* ───────── Account deletion ───────── */
export function DeleteAccountForm({ email }: { email: string | null }) {
  const [state, action] = useActionState<FormState<DeletionField>, FormData>(requestAccountDeletion, { status: "idle" });
  const [typed, setTyped] = useState("");
  const server = state.status === "error" ? state.fieldErrors ?? {} : {};
  const matches = Boolean(email) && typed.trim().toLowerCase() === email!.toLowerCase();
  return (
    <form action={action} noValidate className="grid max-w-md gap-4">
      <TextField
        label="Type your account email to confirm"
        name="confirmEmail"
        type="email"
        autoComplete="off"
        value={typed}
        onChange={(e) => setTyped(e.target.value)}
        hint={email ? <>Your email: <span className="font-semibold text-ink-950">{email}</span></> : undefined}
        error={server.confirmEmail}
      />
      <FormStatus state={state} />
      <DeleteSubmit disabled={!matches} />
    </form>
  );
}

function DeleteSubmit({ disabled }: { disabled: boolean }) {
  return (
    <SubmitButton disabled={disabled} pendingLabel="Submitting request…" className={`${submitCls} bg-coral-600 shadow-none hover:bg-[#c12f4f] disabled:opacity-50 disabled:hover:bg-coral-600`}>
      Delete my account
    </SubmitButton>
  );
}

/* ───────── Support ───────── */
const categories = [
  { value: "connection", label: "Instagram connection" },
  { value: "automation", label: "Automation setup" },
  { value: "delivery", label: "Private reply delivery" },
  { value: "billing", label: "Billing and plans" },
  { value: "account", label: "Account and sign-in" },
  { value: "other", label: "Something else" },
];

export function SupportTicketForm({ accounts }: { accounts: { id: string; username: string }[] }) {
  const [state, action] = useActionState<FormState<TicketField>, FormData>(submitSupportTicket, { status: "idle" });
  const { clientErrors, onSubmit, clear } = useClientValidation<TicketField>((fd) =>
    v.compact<TicketField>({
      category: v.str(fd.get("category")) ? undefined : "Choose a topic.",
      subject: v.str(fd.get("subject")).length < 4 ? "Add a short subject." : undefined,
      message: v.message(v.str(fd.get("message"))),
      instagramAccountId: undefined,
    }),
  );
  const server = state.status === "error" ? state.fieldErrors ?? {} : {};
  const values = state.status === "error" ? state.values ?? {} : {};
  const err = (f: TicketField) => clientErrors[f] ?? server[f];
  if (state.status === "success") return <FormStatus state={state} />;
  return (
    <form action={action} onSubmit={onSubmit} noValidate className="grid gap-4">
      <div className="grid gap-4 sm:grid-cols-2">
        <SelectField label="Topic" name="category" required placeholder="Choose a topic" options={categories} defaultValue={values.category ?? ""} error={err("category")} onChange={() => clear("category")} />
        {accounts.length ? (
          <SelectField label="Instagram account" name="instagramAccountId" optional placeholder="Not about a specific account" options={accounts.map((a) => ({ value: a.id, label: `@${a.username}` }))} defaultValue={values.instagramAccountId ?? ""} error={err("instagramAccountId")} />
        ) : null}
      </div>
      <TextField label="Subject" name="subject" maxLength={120} required defaultValue={values.subject} error={err("subject")} onInput={() => clear("subject")} />
      <TextareaField label="How can we help?" name="message" rows={5} required defaultValue={values.message} error={err("message")} onInput={() => clear("message")} hint="Include the automation name and what you expected to happen. Never share your Instagram password or card details." />
      <FormStatus state={state} />
      <SubmitButton pendingLabel="Sending…" className={submitCls}>Send request</SubmitButton>
    </form>
  );
}
