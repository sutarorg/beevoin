"use client";

import { useActionState } from "react";
import { submitHelpRequest, type HelpField } from "@/app/actions/support";
import type { FormState } from "@/lib/api/types";
import * as v from "@/lib/api/validation";
import { FormStatus, SelectField, SubmitButton, TextField, TextareaField, useClientValidation } from "./fields";

const categories = [
  { value: "connection", label: "Connecting Instagram" },
  { value: "automation", label: "Creating or editing an automation" },
  { value: "delivery", label: "Replies not delivered" },
  { value: "billing", label: "Billing and plans" },
  { value: "account", label: "Login and account" },
  { value: "other", label: "Something else" },
];

export function HelpForm() {
  const [state, action] = useActionState<FormState<HelpField>, FormData>(submitHelpRequest, { status: "idle" });
  const { clientErrors, onSubmit, clear } = useClientValidation<HelpField>((fd) =>
    v.compact<HelpField>({
      name: v.name(v.str(fd.get("name"))),
      email: v.email(v.str(fd.get("email"))),
      category: v.str(fd.get("category")) ? undefined : "Choose what your request is about.",
      subject: v.str(fd.get("subject")) ? undefined : "Add a short subject.",
      message: v.message(v.str(fd.get("message"))),
      instagramUsername: undefined,
    }),
  );
  const server = state.status === "error" ? state.fieldErrors ?? {} : {};
  const values = state.status === "error" ? state.values ?? {} : {};
  const err = (f: HelpField) => clientErrors[f] ?? server[f];

  if (state.status === "success") return <FormStatus state={state} />;

  return (
    <form action={action} onSubmit={onSubmit} noValidate className="grid gap-5">
      <div className="grid gap-5 sm:grid-cols-2">
        <TextField label="Name" name="name" autoComplete="name" required defaultValue={values.name} error={err("name")} onInput={() => clear("name")} />
        <TextField label="Account email" name="email" type="email" inputMode="email" autoComplete="email" required defaultValue={values.email} error={err("email")} onInput={() => clear("email")} hint="The email you use for Beevo." />
      </div>
      <div className="grid gap-5 sm:grid-cols-2">
        <SelectField label="What’s it about?" name="category" required placeholder="Choose a category" options={categories} defaultValue={values.category ?? ""} error={err("category")} onChange={() => clear("category")} />
        <TextField label="Instagram username" name="instagramUsername" optional autoComplete="off" spellCheck={false} placeholder="yourhandle" defaultValue={values.instagramUsername} error={err("instagramUsername")} onInput={() => clear("instagramUsername")} />
      </div>
      <TextField label="Subject" name="subject" required maxLength={v.limits.subject.max} defaultValue={values.subject} error={err("subject")} onInput={() => clear("subject")} />
      <TextareaField
        label="Describe the problem"
        name="message"
        required
        maxLength={v.limits.message.max}
        defaultValue={values.message}
        error={err("message")}
        onInput={() => clear("message")}
        hint="Include the post and roughly when the comment was made. Never share your Instagram password."
      />
      <div aria-hidden="true" className="absolute -left-[9999px] h-px w-px overflow-hidden">
        <label>Leave this field empty<input type="text" name="company_website" tabIndex={-1} autoComplete="off" /></label>
      </div>
      <FormStatus state={state} />
      <SubmitButton pendingLabel="Sending…" className="sm:w-auto sm:justify-self-start">Send request</SubmitButton>
    </form>
  );
}
