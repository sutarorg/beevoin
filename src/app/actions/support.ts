"use server";

import { supportApi } from "@/lib/api/services";
import type { FormState } from "@/lib/api/types";
import type { ContactTopic, HelpCategory } from "@/lib/api/contracts";
import * as v from "@/lib/api/validation";

const contactTopics: ContactTopic[] = ["sales", "billing", "account", "privacy", "partnership", "other"];
const helpCategories: HelpCategory[] = ["connection", "automation", "delivery", "billing", "account", "other"];

export type ContactField = "name" | "email" | "topic" | "message" | "consent";

export async function submitContact(_prev: FormState<ContactField>, fd: FormData): Promise<FormState<ContactField>> {
  if (v.str(fd.get("company_website"))) return { status: "error", code: "validation", message: "Your message couldn't be sent." }; // honeypot
  const values = { name: v.str(fd.get("name")), email: v.str(fd.get("email")), topic: v.str(fd.get("topic")), message: v.str(fd.get("message")), consent: v.str(fd.get("consent")) };
  const fieldErrors = v.compact<ContactField>({
    name: v.name(values.name),
    email: v.email(values.email),
    topic: contactTopics.includes(values.topic as ContactTopic) ? undefined : "Choose a topic.",
    message: v.message(values.message),
    consent: values.consent ? undefined : "Please confirm you’ve read how we use your details.",
  });
  if (Object.keys(fieldErrors).length) return { status: "error", code: "validation", message: "Please fix the highlighted fields.", fieldErrors, values };

  const res = await supportApi.contact({ name: values.name, email: values.email, topic: values.topic as ContactTopic, message: values.message });
  if (!res.ok) return { status: "error", code: res.code, message: res.message, fieldErrors: res.fieldErrors, values };
  return { status: "success", message: `Thanks — your message has been received. Reference: ${res.data.reference}.` };
}

export type HelpField = "name" | "email" | "category" | "subject" | "message" | "instagramUsername";

export async function submitHelpRequest(_prev: FormState<HelpField>, fd: FormData): Promise<FormState<HelpField>> {
  if (v.str(fd.get("company_website"))) return { status: "error", code: "validation", message: "Your request couldn't be sent." };
  const values = {
    name: v.str(fd.get("name")),
    email: v.str(fd.get("email")),
    category: v.str(fd.get("category")),
    subject: v.str(fd.get("subject")),
    message: v.str(fd.get("message")),
    instagramUsername: v.str(fd.get("instagramUsername")).replace(/^@/, ""),
  };
  const fieldErrors = v.compact<HelpField>({
    name: v.name(values.name),
    email: v.email(values.email),
    category: helpCategories.includes(values.category as HelpCategory) ? undefined : "Choose what your request is about.",
    subject: !values.subject ? "Add a short subject." : values.subject.length > v.limits.subject.max ? `Keep the subject under ${v.limits.subject.max} characters.` : undefined,
    message: v.message(values.message),
    instagramUsername: values.instagramUsername && !/^[A-Za-z0-9._]{1,30}$/.test(values.instagramUsername) ? "Instagram usernames use letters, numbers, full stops and underscores (max 30)." : undefined,
  });
  if (Object.keys(fieldErrors).length) return { status: "error", code: "validation", message: "Please fix the highlighted fields.", fieldErrors, values };

  const res = await supportApi.helpRequest({ ...values, category: values.category as HelpCategory, instagramUsername: values.instagramUsername || undefined });
  if (!res.ok) return { status: "error", code: res.code, message: res.message, fieldErrors: res.fieldErrors, values };
  return { status: "success", message: `Your request has been received. Reference: ${res.data.reference}. We’ll reply by email.` };
}
