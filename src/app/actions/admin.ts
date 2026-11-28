"use server";

import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { adminApi, testimonialsApi } from "@/lib/api/admin";
import type { ApiFailure, FormState } from "@/lib/api/types";
import type {
  AdminOperation,
  AdminOperationResult,
  EvidenceKind,
  IntegrationCheck,
  IntegrationKey,
  Testimonial,
  TestimonialAction,
} from "@/lib/api/admin-contracts";
import { adminActionGate } from "@/lib/auth/admin";
import { loginUrl } from "@/lib/auth/redirect";
import { getSession } from "@/lib/auth/session";
import type { ActionResult } from "@/lib/dashboard/action-result";
import { explain, type Explained } from "@/lib/dashboard/errors";
import { CONSENT_VERSION, type FeedbackField } from "@/lib/admin/consent";

/* All admin mutations: (1) re-check the admin role with the backend, (2) validate input, (3) let the backend
   execute AND write the audit entry, (4) report only what the backend confirmed. Nothing changes in local state alone. */

/** Checkboxes post "yes" (CheckboxField) or "on" (native default). */
const checked = (f: FormData, k: string) => f.get(k) === "yes" || f.get(k) === "on";
const ID = /^[A-Za-z0-9_.:-]{1,80}$/;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const badInputError: Explained = { title: "That request wasn’t valid", message: "Reload the page and try again. Nothing was changed.", tone: "error" };
const badInput: ActionResult<never> = { ok: false, error: badInputError };

async function fail(res: ApiFailure, fallbackPath = "/admin"): Promise<ActionResult<never>> {
  if (res.code === "unauthorized") {
    const ref = (await headers()).get("referer");
    let path = fallbackPath;
    try {
      if (ref) path = new URL(ref).pathname;
    } catch {}
    redirect(loginUrl(path, "expired"));
  }
  const reference = typeof res.details?.correlationId === "string" ? res.details.correlationId : undefined;
  return { ok: false, error: { ...explain(res), ...adminReason(res), reference }, fieldErrors: res.fieldErrors };
}

/** Admin-specific wording for backend domain codes. */
function adminReason(res: ApiFailure): Partial<Explained> {
  switch (res.reason) {
    case "version_conflict":
      return { title: "This record changed", message: "Someone else updated it first. Reload to see the latest state, then decide again. Nothing was changed.", retry: false };
    case "invalid_transition":
      return { title: "That step isn’t allowed from the current state", message: res.message, tone: "warning" };
    case "publish_requirements_unmet":
      return { title: "Not ready to publish", message: res.message || "Evidence, valid consent and approval are all required first.", tone: "warning" };
    case "confirmation_mismatch":
      return { title: "Confirmation didn’t match", message: "Type the value exactly as shown to confirm. Nothing was changed." };
    case "mfa_required":
      return { title: "Multi-factor sign-in required", message: "This action needs an admin session verified with MFA. Sign in again with MFA, then retry." };
    case "already_in_state":
      return { title: "Nothing to change", message: res.message, tone: "warning" };
    default:
      if (res.code === "forbidden") return { title: "Admin access required", message: "The backend refused this action for your account. Nothing was changed.", action: undefined };
      if (res.code === "not_found") return { title: "Record not found", message: "It may have been deleted. Reload the page.", action: undefined };
      return {};
  }
}

function reasonError(reason: unknown): string | null {
  if (typeof reason !== "string") return "Enter a reason.";
  const r = reason.trim();
  if (r.length < 10) return "Give a reason of at least 10 characters. It is stored in the audit log.";
  if (r.length > 500) return "Keep the reason under 500 characters.";
  return null;
}

/* ───────── Customer operations ───────── */
function validOperation(op: unknown): op is AdminOperation {
  if (!op || typeof op !== "object") return false;
  const o = op as Record<string, unknown>;
  switch (o.type) {
    case "suspend":
      return typeof o.confirmEmail === "string" && o.confirmEmail.length <= 320;
    case "reactivate":
    case "resend_verification":
    case "sync_subscription":
      return true;
    case "disconnect_instagram":
      return typeof o.accountId === "string" && ID.test(o.accountId) && typeof o.confirmUsername === "string" && o.confirmUsername.length <= 60;
    case "pause_automation":
      return typeof o.automationId === "string" && ID.test(o.automationId);
    case "retry_replies":
      return o.automationId === undefined || (typeof o.automationId === "string" && ID.test(o.automationId));
    default:
      return false;
  }
}

export async function runCustomerOperation(customerId: string, operation: AdminOperation, reason: string, requestKey: string): Promise<ActionResult<AdminOperationResult>> {
  if (!ID.test(customerId) || !validOperation(operation) || !UUID.test(requestKey)) return badInput;
  const reasonErr = reasonError(reason);
  if (reasonErr) return { ok: false, error: { title: "Reason needed", message: reasonErr, tone: "warning" }, fieldErrors: { reason: reasonErr } };
  const gate = await adminActionGate();
  if (!gate.ok) return gate.result;
  const res = await adminApi.operate(customerId, { operation, reason: reason.trim(), requestKey });
  if (!res.ok) return fail(res, `/admin/customers/${customerId}`);
  revalidatePath(`/admin/customers/${customerId}`);
  revalidatePath("/admin/customers");
  revalidatePath("/admin/audit-logs");
  return { ok: true, data: res.data, message: res.data.message };
}

/* ───────── Private replies (D2: unconfirmed replies are resolved only against Instagram; never resent) ───────── */
const logPaths = (id: string, customerId?: string) => ["/admin/automation-logs", `/admin/automation-logs?event=${id}`, "/admin/audit-logs", ...(customerId ? [`/admin/customers/${customerId}`] : [])];

/** Checks an unconfirmed reply with Instagram's Conversations API. Found → sent (usage confirmed). Read-only towards the commenter. */
export async function reconcileReply(eventId: string): Promise<ActionResult<null>> {
  if (!UUID.test(eventId)) return badInput;
  const gate = await adminActionGate();
  if (!gate.ok) return gate.result;
  const res = await adminApi.reconcileReply(eventId);
  if (!res.ok) return fail(res, "/admin/automation-logs");
  logPaths(eventId).forEach((p) => revalidatePath(p));
  return {
    ok: true,
    data: null,
    message: res.data.outcome === "confirmed_sent"
      ? "Instagram shows the reply was delivered. It’s now marked as sent and counts towards the customer’s allowance."
      : "Instagram has no record of this reply yet, so it stays unconfirmed. If you’re sure it wasn’t delivered, mark it as not delivered.",
  };
}

/** Admin confirms nothing was delivered: releases the reserved allowance. Beevo never resends it automatically. */
export async function resolveReplyNotSent(eventId: string, reason: string): Promise<ActionResult<null>> {
  if (!UUID.test(eventId)) return badInput;
  const reasonErr = reasonError(reason);
  if (reasonErr) return { ok: false, error: { title: "Reason needed", message: reasonErr, tone: "warning" }, fieldErrors: { reason: reasonErr } };
  const gate = await adminActionGate();
  if (!gate.ok) return gate.result;
  const res = await adminApi.resolveReplyNotSent(eventId, reason.trim());
  if (!res.ok) return fail(res, "/admin/automation-logs");
  logPaths(eventId).forEach((p) => revalidatePath(p));
  return { ok: true, data: null, message: "Marked as not delivered. The reserved allowance was released. Beevo won’t resend this reply." };
}

/** "Retry eligible failed replies" for one customer (D2): synchronous, ≤20, last 7 days, never unconfirmed. */
/* ───────── Integrations ───────── */
const INTEGRATION_KEYS: IntegrationKey[] = ["meta_app", "meta_oauth", "meta_permissions", "meta_webhook", "posts_capability", "reels_proof", "dodo_config", "dodo_merchant_review", "resend", "supabase_auth", "database", "storage"];

export async function recheckIntegration(key: IntegrationKey): Promise<ActionResult<IntegrationCheck>> {
  if (!INTEGRATION_KEYS.includes(key)) return badInput;
  const gate = await adminActionGate();
  if (!gate.ok) return gate.result;
  const res = await adminApi.recheck(key, crypto.randomUUID());
  if (!res.ok) return fail(res, "/admin/integrations");
  revalidatePath("/admin/integrations");
  revalidatePath("/admin");
  return { ok: true, data: res.data, message: "Check finished. The status shown is the backend’s latest result." };
}

/* ───────── Testimonials (admin) ───────── */
const ACTIONS: TestimonialAction[] = ["request_evidence", "request_consent", "approve", "reject", "publish", "unpublish"];
const NOTE_REQUIRED: TestimonialAction[] = ["request_evidence", "request_consent", "reject", "unpublish"];

export async function transitionTestimonial(id: string, action: TestimonialAction, note: string, version: number, requestKey: string): Promise<ActionResult<Testimonial>> {
  if (!ID.test(id) || !ACTIONS.includes(action) || !Number.isInteger(version) || version < 0 || !UUID.test(requestKey) || typeof note !== "string") return badInput;
  const n = note.trim();
  if (NOTE_REQUIRED.includes(action) && n.length < 10) return { ok: false, error: { title: "Add a note", message: "Write at least 10 characters so the decision is clear in the audit log.", tone: "warning" }, fieldErrors: { note: "At least 10 characters." } };
  if (n.length > 1000) return { ok: false, error: { title: "Note too long", message: "Keep the note under 1,000 characters.", tone: "warning" }, fieldErrors: { note: "Under 1,000 characters." } };
  const gate = await adminActionGate();
  if (!gate.ok) return gate.result;
  const res = await adminApi.transition(id, { action, note: n, version, requestKey });
  if (!res.ok) return fail(res, "/admin/testimonials");
  revalidatePath("/admin/testimonials");
  return { ok: true, data: res.data, message: `Saved. The testimonial is now “${res.data.state.replace(/_/g, " ")}”.` };
}

const EVIDENCE_KINDS: EvidenceKind[] = ["screenshot", "document", "email", "note"];
const EVIDENCE_TYPES = ["image/png", "image/jpeg", "image/webp", "application/pdf"];
const MAX_EVIDENCE_BYTES = 5 * 1024 * 1024;

export async function addTestimonialEvidence(id: string, version: number, form: FormData): Promise<ActionResult<Testimonial>> {
  if (!ID.test(id) || !Number.isInteger(version)) return badInput;
  const kind = String(form.get("kind") ?? "");
  const description = String(form.get("description") ?? "").trim();
  const file = form.get("file");
  const errs: Record<string, string> = {};
  if (!EVIDENCE_KINDS.includes(kind as EvidenceKind)) errs.kind = "Choose the evidence type.";
  if (description.length < 10 || description.length > 500) errs.description = "Describe the evidence in 10–500 characters (what it shows and where it came from).";
  const hasFile = file instanceof File && file.size > 0;
  if (hasFile) {
    if (!EVIDENCE_TYPES.includes(file.type)) errs.file = "Use a PNG, JPEG, WebP or PDF file.";
    else if (file.size > MAX_EVIDENCE_BYTES) errs.file = "Files must be 5 MB or smaller.";
  } else if (kind === "screenshot" || kind === "document") errs.file = "Attach the file for this evidence type.";
  if (Object.keys(errs).length) return { ok: false, error: { title: "Check the evidence details", message: "Fix the highlighted fields. Nothing was uploaded.", tone: "warning" }, fieldErrors: errs };
  const gate = await adminActionGate();
  if (!gate.ok) return gate.result;
  const out = new FormData();
  out.set("kind", kind);
  out.set("description", description);
  out.set("version", String(version));
  out.set("requestKey", crypto.randomUUID());
  if (hasFile) out.set("file", file, file.name.slice(0, 120));
  const res = await adminApi.addEvidence(id, out);
  if (!res.ok) return fail(res, "/admin/testimonials");
  revalidatePath("/admin/testimonials");
  return { ok: true, data: res.data, message: "Evidence added and recorded in the audit log." };
}

export type IntakeField = "customerId" | "text" | "publicName" | "publicRole" | "evidenceKind" | "evidenceDescription" | "file" | "verbatim";
const INTAKE_KINDS = ["email", "screenshot", "document"];

/** Admin intake of feedback a customer sent outside the product. Never creates consent: the record waits for the customer. */
export async function recordTestimonial(form: FormData): Promise<ActionResult<Testimonial>> {
  const v = {
    customerId: String(form.get("customerId") ?? "").trim(),
    text: String(form.get("text") ?? "").trim(),
    publicName: String(form.get("publicName") ?? "").trim(),
    publicRole: String(form.get("publicRole") ?? "").trim(),
    evidenceKind: String(form.get("evidenceKind") ?? ""),
    evidenceDescription: String(form.get("evidenceDescription") ?? "").trim(),
  };
  const file = form.get("file");
  const hasFile = file instanceof File && file.size > 0;
  const fe: Partial<Record<IntakeField, string>> = {};
  if (!ID.test(v.customerId)) fe.customerId = "Enter the customer ID exactly as shown on their customer page.";
  if (v.text.length < 20 || v.text.length > 600) fe.text = "Paste the customer’s words exactly (20–600 characters).";
  if (v.publicName.length < 2 || v.publicName.length > 60) fe.publicName = "Enter the name the customer asked to appear (2–60 characters).";
  if (v.publicRole.length > 80) fe.publicRole = "Keep this under 80 characters.";
  if (!INTAKE_KINDS.includes(v.evidenceKind)) fe.evidenceKind = "Choose where the feedback came from.";
  if (v.evidenceDescription.length < 10 || v.evidenceDescription.length > 500) fe.evidenceDescription = "Describe the source in 10–500 characters (e.g. sender address, date, subject).";
  if (!hasFile) fe.file = "Attach the original email export, screenshot or document.";
  else if (!EVIDENCE_TYPES.includes(file.type)) fe.file = "Use a PNG, JPEG, WebP or PDF file.";
  else if (file.size > MAX_EVIDENCE_BYTES) fe.file = "Files must be 5 MB or smaller.";
  if (!checked(form, "verbatim")) fe.verbatim = "Confirm the text is copied exactly from the evidence.";
  if (Object.keys(fe).length) return { ok: false, error: { title: "Check the highlighted fields", message: "Nothing was saved.", tone: "warning" }, fieldErrors: fe };
  const gate = await adminActionGate();
  if (!gate.ok) return gate.result;
  const out = new FormData();
  for (const [k, val] of Object.entries(v)) out.set(k, val);
  out.set("requestKey", crypto.randomUUID());
  if (hasFile) out.set("file", file, file.name.slice(0, 120));
  const res = await adminApi.recordTestimonial(out);
  if (!res.ok) return fail(res, "/admin/testimonials");
  revalidatePath("/admin/testimonials");
  return { ok: true, data: res.data, message: "Recorded. It stays in “Consent required” until the customer gives permission from their dashboard." };
}

/* ───────── Testimonials (customer side) ───────── */
const PORTRAIT_TYPES = ["image/png", "image/jpeg", "image/webp"];

export async function submitTestimonial(_prev: FormState<FeedbackField>, form: FormData): Promise<FormState<FeedbackField>> {
  const session = await getSession();
  if (!session) redirect(loginUrl("/dashboard/settings/feedback", "expired"));
  const values = {
    text: String(form.get("text") ?? "").trim(),
    publicName: String(form.get("publicName") ?? "").trim(),
    publicRole: String(form.get("publicRole") ?? "").trim(),
    materialConnection: String(form.get("materialConnection") ?? ""),
    materialDetails: String(form.get("materialDetails") ?? "").trim(),
  };
  const consent = checked(form, "consent");
  const portrait = form.get("portrait");
  const portraitRights = checked(form, "portraitRights");
  const hasPortrait = portrait instanceof File && portrait.size > 0;
  const fe: Partial<Record<FeedbackField, string>> = {};
  if (values.text.length < 20) fe.text = "Write at least 20 characters about your own experience.";
  else if (values.text.length > 600) fe.text = "Keep it under 600 characters.";
  if (values.publicName.length < 2 || values.publicName.length > 60) fe.publicName = "Enter how your name should appear (2–60 characters).";
  if (values.publicRole.length > 80) fe.publicRole = "Keep this under 80 characters.";
  if (values.materialConnection !== "no" && values.materialConnection !== "yes") fe.materialConnection = "Tell us whether you received anything for this feedback.";
  if (values.materialConnection === "yes" && values.materialDetails.length < 3) fe.materialDetails = "Say what you received, so it can be disclosed.";
  if (hasPortrait) {
    if (!PORTRAIT_TYPES.includes(portrait.type)) fe.portrait = "Use a PNG, JPEG or WebP photo.";
    else if (portrait.size > 2 * 1024 * 1024) fe.portrait = "Photos must be 2 MB or smaller.";
    else if (!portraitRights) fe.portraitRights = "Confirm this is a real photo of you that you have the right to share.";
  }
  if (!consent) fe.consent = "Your permission is required before Beevo can review this for publication.";
  if (Object.keys(fe).length) return { status: "error", code: "validation", message: "Check the highlighted fields.", fieldErrors: fe, values };

  const out = new FormData();
  out.set("text", values.text);
  out.set("publicName", values.publicName);
  out.set("publicRole", values.publicRole);
  out.set("materialConnection", values.materialConnection);
  out.set("materialDetails", values.materialConnection === "yes" ? values.materialDetails : "");
  out.set("consentVersion", CONSENT_VERSION);
  out.set("consent", "given");
  out.set("requestKey", crypto.randomUUID());
  if (hasPortrait) {
    out.set("portrait", portrait, portrait.name.slice(0, 120));
    out.set("portraitRights", "granted");
  }
  const res = await testimonialsApi.submit(out);
  if (!res.ok) {
    if (res.code === "unauthorized") redirect(loginUrl("/dashboard/settings/feedback", "expired"));
    const e = explain(res);
    return { status: "error", code: res.code, message: `${e.title}. ${e.message}`, fieldErrors: res.fieldErrors as Partial<Record<FeedbackField, string>> | undefined, values };
  }
  revalidatePath("/dashboard/settings/feedback");
  return { status: "success", message: "Thanks — your feedback was sent for review. Nothing is published until a reviewer approves it, and you can withdraw your consent at any time." };
}

export async function setTestimonialConsent(id: string, action: "give" | "withdraw", material?: { received: boolean; details: string }): Promise<ActionResult<null>> {
  if (!ID.test(id) || (action !== "give" && action !== "withdraw")) return badInput;
  if (action === "give") {
    if (!material || typeof material.received !== "boolean" || typeof material.details !== "string") return { ok: false, error: { title: "One more answer needed", message: "Tell us whether you received anything from Beevo for this feedback.", tone: "warning" }, fieldErrors: { materialConnection: "Choose an answer." } };
    if (material.received && material.details.trim().length < 3) return { ok: false, error: { title: "One more answer needed", message: "Say what you received, so it can be disclosed next to your feedback.", tone: "warning" }, fieldErrors: { materialDetails: "Say what you received." } };
    if (material.details.length > 200) return badInput;
  }
  const session = await getSession();
  if (!session) redirect(loginUrl("/dashboard/settings/feedback", "expired"));
  const res = await testimonialsApi.consent(
    id,
    action === "give"
      ? { action, requestKey: crypto.randomUUID(), consentVersion: CONSENT_VERSION, materialConnection: { received: material!.received, details: material!.received ? material!.details.trim() : null } }
      : { action, requestKey: crypto.randomUUID() },
  );
  if (!res.ok) return fail(res, "/dashboard/settings/feedback");
  revalidatePath("/dashboard/settings/feedback");
  return { ok: true, data: null, message: action === "withdraw" ? "Consent withdrawn. If it was published, it has been taken down." : "Consent recorded." };
}
