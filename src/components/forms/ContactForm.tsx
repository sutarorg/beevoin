"use client";

import Link from "next/link";
import { useActionState } from "react";
import { submitContact, type ContactField } from "@/app/actions/support";
import type { FormState } from "@/lib/api/types";
import * as v from "@/lib/api/validation";
import { CheckboxField, FormStatus, SelectField, SubmitButton, TextField, TextareaField, useClientValidation } from "./fields";

const topics = [
  { value: "sales", label: "Plans and pricing" },
  { value: "billing", label: "Billing" },
  { value: "account", label: "My account" },
  { value: "privacy", label: "Privacy or data request" },
  { value: "partnership", label: "Partnership" },
  { value: "other", label: "Something else" },
];

export function ContactForm() {
  const [state, action] = useActionState<FormState<ContactField>, FormData>(submitContact, { status: "idle" });
  const { clientErrors, onSubmit, clear } = useClientValidation<ContactField>((fd) =>
    v.compact<ContactField>({
      name: v.name(v.str(fd.get("name"))),
      email: v.email(v.str(fd.get("email"))),
      topic: v.str(fd.get("topic")) ? undefined : "Choose a topic.",
      message: v.message(v.str(fd.get("message"))),
      consent: fd.get("consent") ? undefined : "Please confirm you’ve read how we use your details.",
    }),
  );
  const server = state.status === "error" ? state.fieldErrors ?? {} : {};
  const values = state.status === "error" ? state.values ?? {} : {};
  const err = (f: ContactField) => clientErrors[f] ?? server[f];

  if (state.status === "success") return <FormStatus state={state} />;

  return (
    <form action={action} onSubmit={onSubmit} noValidate className="grid gap-5" aria-describedby="contact-status">
      <div className="grid gap-5 sm:grid-cols-2">
        <TextField label="Name" name="name" autoComplete="name" required defaultValue={values.name} error={err("name")} onInput={() => clear("name")} />
        <TextField label="Email" name="email" type="email" inputMode="email" autoComplete="email" required defaultValue={values.email} error={err("email")} onInput={() => clear("email")} />
      </div>
      <SelectField label="Topic" name="topic" required placeholder="Choose a topic" options={topics} defaultValue={values.topic ?? ""} error={err("topic")} onChange={() => clear("topic")} />
      <TextareaField
        label="Message"
        name="message"
        required
        maxLength={v.limits.message.max}
        defaultValue={values.message}
        error={err("message")}
        onInput={() => clear("message")}
        hint="Please don’t include passwords or payment card details."
      />
      <div aria-hidden="true" className="absolute -left-[9999px] h-px w-px overflow-hidden">
        <label>Leave this field empty<input type="text" name="company_website" tabIndex={-1} autoComplete="off" /></label>
      </div>
      <CheckboxField name="consent" error={err("consent")} defaultChecked={values.consent === "yes"}>
        I understand Beevo will use these details only to respond to my message, as described in the{" "}
        <Link href="/privacy-policy" className="font-semibold text-violet-700 underline underline-offset-2">Privacy Policy</Link>.
      </CheckboxField>
      <FormStatus state={state} id="contact-status" />
      <SubmitButton pendingLabel="Sending…" className="sm:w-auto sm:justify-self-start">Send message</SubmitButton>
    </form>
  );
}
