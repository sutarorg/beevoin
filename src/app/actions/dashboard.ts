"use server";

import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import type { ApiFailure, ApiResult, FormState } from "@/lib/api/types";
import {
  accountApi, automationsApi, billingApi, dashboardSupportApi, exportsApi, instagramApi, profileApi,
} from "@/lib/api/dashboard";
import type {
  AutomationDraft, AutomationRef, AutomationValidateRequest, AutomationValidationResult, CheckoutStatus, DataExport, MediaEligibility, MediaPage, SupportCategory, ValidationIssue,
} from "@/lib/api/dashboard-contracts";
import { explain, type Explained } from "@/lib/dashboard/errors";
import type { ActionResult } from "@/lib/dashboard/action-result";
import { issueCopy, toInput, validateDraft } from "@/lib/automation/validate";
import { isRequestKey, readValidation, type PublishResponse } from "@/lib/automation/results";
import { getPlan, type BillingInterval, type PlanId } from "@/content/pricing";
import { loginUrl } from "@/lib/auth/redirect";
import { createSupabaseServer } from "@/lib/supabase/server";
import { AUTH_NOT_CONFIGURED_MESSAGE } from "@/lib/supabase/config";
import { getSession } from "@/lib/auth/session";
import * as v from "@/lib/api/validation";
import { isDodoUrl, isMetaAuthorizeUrl } from "@/lib/external-urls";
import { retrySummary } from "@/lib/dashboard/retry";

/* ───────── helpers ───────── */
const ID = /^[A-Za-z0-9_-]{1,100}$/;
const badInputError: Explained = { title: "That request wasn’t valid", message: "Reload the page and try again.", tone: "error" };
const badInput: ActionResult<never> = { ok: false, error: badInputError };

async function fail(res: ApiFailure): Promise<ActionResult<never>> {
  if (res.code === "unauthorized") {
    const ref = (await headers()).get("referer");
    let path = "/dashboard";
    try {
      if (ref) path = new URL(ref).pathname;
    } catch {}
    redirect(loginUrl(path, "expired"));
  }
  return { ok: false, error: explain(res), fieldErrors: res.fieldErrors };
}

async function done<T, R>(res: ApiResult<T>, map: (d: T) => R, paths: string[] = [], message?: string): Promise<ActionResult<R>> {
  if (!res.ok) return fail(res);
  paths.forEach((p) => revalidatePath(p));
  return { ok: true, data: map(res.data), message };
}

const isPlan = (p: string): p is PlanId => Boolean(getPlan(p));
const isInterval = (i: string): i is BillingInterval => i === "monthly" || i === "annual";

/* ───────── Automations ───────── */
const uncertainError: Explained = {
  title: "We couldn’t confirm whether this was saved",
  message: "The connection dropped before Beevo answered. Your settings are kept here. Check again before trying anything else — nothing will be published twice.",
  retry: true,
  tone: "pending",
};
const notPublishedError: Explained = {
  title: "Not published",
  message: "Beevo confirmed that nothing was saved. Your settings are kept here, so you can safely try again.",
  retry: true,
  tone: "error",
};
const invalidError: Explained = { title: "Some settings need attention", message: "Fix the items listed below, then try again. Nothing was published.", tone: "warning" };

/** Codes allowed to be incomplete when saving a draft (publishing requires everything). */
const DRAFT_OPTIONAL = new Set(["reply_text_required", "keywords_required"]);

function blockingIssues(draft: AutomationDraft, publish: boolean): ValidationIssue[] {
  return validateDraft(draft).filter((i) => i.severity === "error" && (publish || !DRAFT_OPTIONAL.has(i.code)));
}

function draftShapeOk(d: unknown): d is AutomationDraft {
  if (!d || typeof d !== "object") return false;
  const x = d as AutomationDraft;
  return typeof x.name === "string" && x.name.length <= 400
    && (x.accountId === null || (typeof x.accountId === "string" && ID.test(x.accountId)))
    && (x.mediaId === null || (typeof x.mediaId === "string" && ID.test(x.mediaId)))
    && (x.triggerType === null || x.triggerType === "any_comment" || x.triggerType === "keyword")
    && Array.isArray(x.keywords) && x.keywords.length <= 100 && x.keywords.every((k) => typeof k === "string" && k.length <= 400)
    && !!x.reply && typeof x.reply.text === "string" && x.reply.text.length <= 8000
    && Array.isArray(x.reply.links) && x.reply.links.length <= 20 && x.reply.links.every((l) => typeof l === "string" && l.length <= 2000);
}

const automationPaths = (id?: string) => ["/dashboard", "/dashboard/automations", ...(id ? [`/dashboard/automations/${id}`] : [])];

/** Maps a failed create/update/resume to the builder’s PublishResponse. */
async function publishFailure(res: ApiFailure, requestKey: string | null): Promise<PublishResponse> {
  if (res.code === "unauthorized") return fail(res) as never;
  if (res.reason === "automation_invalid" || res.reason === "automation_conflict" || res.code === "validation") {
    const validation = readValidation(res.details);
    return { ok: false, kind: "invalid", error: explain(res.reason ? res : { ...res, reason: "automation_invalid" }), issues: validation?.issues ?? [], validation };
  }
  if (res.code === "unavailable" && requestKey) return checkRequest(requestKey);
  return { ok: false, kind: "error", error: explain(res) };
}

async function checkRequest(requestKey: string): Promise<PublishResponse> {
  const r = await automationsApi.request(requestKey);
  if (r.ok) {
    automationPaths(r.data.automation.id).forEach((p) => revalidatePath(p));
    return { ok: true, data: r.data, recovered: true };
  }
  if (r.code === "not_found") return { ok: false, kind: "not_published", error: notPublishedError };
  if (r.code === "unauthorized") return fail(r) as never;
  return { ok: false, kind: "uncertain", error: uncertainError };
}

/**
 * Create (no id) or update (id + version) an automation. `publish` true → active; false → draft / keep paused.
 * The backend re-validates everything atomically and is idempotent per `requestKey`.
 */
export async function publishAutomation(req: { id?: string; version?: number; draft: AutomationDraft; requestKey: string; publish: boolean }): Promise<PublishResponse> {
  if (!req || !draftShapeOk(req.draft) || !isRequestKey(req.requestKey) || typeof req.publish !== "boolean") return { ok: false, kind: "error", error: badInputError };
  if (req.id !== undefined && (!ID.test(req.id) || !Number.isInteger(req.version))) return { ok: false, kind: "error", error: badInputError };
  const issues = blockingIssues(req.draft, req.publish);
  if (issues.length) return { ok: false, kind: "invalid", error: invalidError, issues };
  const input = toInput(req.draft, req.requestKey, req.publish);
  const res = req.id ? await automationsApi.update(req.id, { ...input, version: req.version! }) : await automationsApi.create(input);
  if (!res.ok) return publishFailure(res, req.requestKey);
  automationPaths(res.data.automation.id).forEach((p) => revalidatePath(p));
  return { ok: true, data: res.data };
}

/** Re-checks the outcome of an uncertain publish by its requestKey. Never re-submits. */
export async function checkPublishRequest(requestKey: string): Promise<PublishResponse> {
  if (!isRequestKey(requestKey)) return { ok: false, kind: "error", error: badInputError };
  return checkRequest(requestKey);
}

/** Server-side validation of unsaved input (draft) or of the saved automation (automationId, draft null). */
export async function validateAutomationConfig(req: { draft: AutomationDraft | null; automationId: string | null; intent: "draft" | "publish" }): Promise<ActionResult<AutomationValidationResult>> {
  if (!req || (req.intent !== "draft" && req.intent !== "publish")) return badInput;
  if (req.automationId !== null && !ID.test(req.automationId)) return badInput;
  if (req.draft === null && req.automationId === null) return badInput;
  if (req.draft !== null && !draftShapeOk(req.draft)) return badInput;
  let input: AutomationValidateRequest["input"] = null;
  if (req.draft) {
    const { publish: _p, requestKey: _k, ...rest } = toInput(req.draft, "", false);
    void _p; void _k;
    input = rest;
  }
  return done(await automationsApi.validate({ intent: req.intent, automationId: req.automationId, input }), (v) => v);
}

/** Fresh eligibility check for one media item. */
export async function checkMediaEligibility(accountId: string, mediaId: string): Promise<ActionResult<MediaEligibility>> {
  if (!ID.test(accountId) || !ID.test(mediaId)) return badInput;
  return done(await instagramApi.mediaEligibility(accountId, mediaId), (m) => m);
}

/** Resume = validate the saved configuration first, then ask the backend (which re-checks atomically) to activate it. */
export async function resumeAutomation(id: string, version: number): Promise<PublishResponse> {
  if (!ID.test(id) || !Number.isInteger(version)) return { ok: false, kind: "error", error: badInputError };
  const check = await automationsApi.validate({ intent: "publish", automationId: id, input: null });
  if (!check.ok) return publishFailure(check, null);
  if (!check.data.valid) return { ok: false, kind: "invalid", error: { ...invalidError, title: "This automation can’t be resumed yet", message: "Beevo re-checked it and found settings that must be fixed first. It stays paused." }, issues: check.data.issues, validation: check.data };
  const res = await automationsApi.setStatus(id, "active", version);
  if (!res.ok) return publishFailure(res, null);
  automationPaths(id).forEach((p) => revalidatePath(p));
  return { ok: true, data: { automation: res.data, outcome: "published", replayed: false } };
}

/** Resume/publish from the list: same server checks as resumeAutomation, reported as a plain ActionResult. */
export async function resumeFromList(id: string, version: number): Promise<ActionResult<null>> {
  const r = await resumeAutomation(id, version);
  if (r.ok) return { ok: true, data: null, message: "Automation is now active." };
  if (r.kind === "invalid") {
    const first = r.issues.find((i) => i.severity === "error");
    return { ok: false, error: { title: r.error.title, message: first ? `${issueCopy[first.code] ?? first.message} It stays inactive.` : r.error.message, action: { label: "Review and fix", href: `/dashboard/automations/${id}` }, tone: "warning" } };
  }
  return { ok: false, error: r.error };
}

/** Pause only. Resuming goes through resumeAutomation (validates first). */
export async function setAutomationStatus(id: string, status: "paused", version: number): Promise<ActionResult<null>> {
  if (!ID.test(id) || status !== "paused" || !Number.isInteger(version)) return badInput;
  const res = await automationsApi.setStatus(id, status, version);
  return done(res, () => null, ["/dashboard", "/dashboard/automations", `/dashboard/automations/${id}`], "Automation paused.");
}

export async function deleteAutomation(id: string, goToList: boolean): Promise<ActionResult<{ redirectTo?: string }>> {
  if (!ID.test(id)) return badInput;
  const res = await automationsApi.remove(id);
  return done(res, () => (goToList ? { redirectTo: "/dashboard/automations?deleted=1" } : {}), ["/dashboard", "/dashboard/automations"], "Automation deleted.");
}

/** D2 "Retry eligible failed replies": synchronous on the server; the message reports the backend's per-comment results. */
export async function retryFailedReplies(id: string): Promise<ActionResult<null>> {
  if (!ID.test(id)) return badInput;
  const res = await automationsApi.retryDeliveries(id);
  if (!res.ok) return fail(res);
  automationPaths(id).forEach((p) => revalidatePath(p));
  return { ok: true, data: null, message: retrySummary(res.data) };
}

export async function loadMedia(accountId: string, cursor?: string): Promise<ActionResult<MediaPage>> {
  if (!ID.test(accountId) || (cursor && cursor.length > 500)) return badInput;
  return done(await instagramApi.media(accountId, cursor), (p) => p);
}

/* ───────── Instagram ───────── */
/** Paths the backend may send the user back to after OAuth. `connect` and `reason` query params are appended. */
const OAUTH_RETURN = /^\/dashboard\/(instagram|automations\/create|automations\/[A-Za-z0-9_-]{1,100}\?edit=1)$/;

export async function startInstagramConnect(reconnectAccountId?: string, returnTo?: string): Promise<ActionResult<{ externalUrl: string }>> {
  if (reconnectAccountId && !ID.test(reconnectAccountId)) return badInput;
  if (returnTo !== undefined && !OAUTH_RETURN.test(returnTo)) return badInput;
  const res = await instagramApi.startOAuth(reconnectAccountId, returnTo);
  if (!res.ok) return fail(res);
  // Only follow Meta's official authorisation endpoints.
  if (!isMetaAuthorizeUrl(res.data.authorizationUrl)) {
    return { ok: false, error: { title: "Couldn’t start the Instagram connection", message: "The connection link wasn’t an official Instagram/Meta address, so Beevo didn’t open it. Please contact support.", tone: "error" } };
  }
  return { ok: true, data: { externalUrl: res.data.authorizationUrl } };
}

export async function refreshAccount(id: string): Promise<ActionResult<null>> {
  if (!ID.test(id)) return badInput;
  return done(await instagramApi.refresh(id), () => null, ["/dashboard/instagram", "/dashboard"], "Account details refreshed.");
}

export async function refreshMedia(id: string): Promise<ActionResult<null>> {
  if (!ID.test(id)) return badInput;
  return done(await instagramApi.refreshMedia(id), () => null, ["/dashboard/instagram"], "Posts refreshed from Instagram.");
}

export async function disconnectAccount(id: string): Promise<ActionResult<{ affected: AutomationRef[] }>> {
  if (!ID.test(id)) return badInput;
  return done(await instagramApi.disconnect(id), (r) => ({ affected: r.affectedAutomations }), ["/dashboard/instagram", "/dashboard", "/dashboard/automations"], "Instagram account disconnected.");
}

/* ───────── Billing ───────── */
const checkoutHost = (url: string): boolean => isDodoUrl(url);
const badCheckout: ActionResult<never> = { ok: false, error: { title: "Checkout couldn’t be opened", message: "The payment link wasn’t from our payment provider, so Beevo didn’t open it. No payment was taken.", tone: "error" } };

export async function startCheckout(plan: string, interval: string): Promise<ActionResult<{ externalUrl: string }>> {
  if (!isPlan(plan) || !isInterval(interval)) return badInput;
  const res = await billingApi.checkout(plan, interval);
  if (!res.ok) return fail(res);
  if (!checkoutHost(res.data.checkoutUrl)) return badCheckout;
  return { ok: true, data: { externalUrl: res.data.checkoutUrl } };
}

export async function changePlan(plan: string, interval: string): Promise<ActionResult<{ externalUrl?: string }>> {
  if (!isPlan(plan) || !isInterval(interval)) return badInput;
  const res = await billingApi.change(plan, interval);
  if (!res.ok) return fail(res);
  if (res.data.checkoutUrl) {
    if (!checkoutHost(res.data.checkoutUrl)) return badCheckout;
    return { ok: true, data: { externalUrl: res.data.checkoutUrl } };
  }
  revalidatePath("/dashboard/billing");
  revalidatePath("/dashboard");
  return { ok: true, data: {}, message: res.data.effective === "immediate" ? "Plan changed." : "Plan change scheduled for your next renewal." };
}

export async function updatePaymentMethod(): Promise<ActionResult<{ externalUrl: string }>> {
  const res = await billingApi.updatePaymentMethod();
  if (!res.ok) return fail(res);
  if (!checkoutHost(res.data.url)) return badCheckout;
  return { ok: true, data: { externalUrl: res.data.url } };
}

export async function cancelSubscription(): Promise<ActionResult<null>> {
  return done(await billingApi.cancel(), () => null, ["/dashboard/billing", "/dashboard"], "Cancellation scheduled.");
}
export async function resumeSubscription(): Promise<ActionResult<null>> {
  return done(await billingApi.resume(), () => null, ["/dashboard/billing", "/dashboard"], "Your subscription will continue.");
}
export async function refreshSubscription(): Promise<ActionResult<null>> {
  return done(await billingApi.refresh(), () => null, ["/dashboard/billing", "/dashboard"], "Subscription status refreshed.");
}
export async function checkCheckout(id: string): Promise<ActionResult<CheckoutStatus>> {
  if (!ID.test(id)) return badInput;
  const res = await billingApi.checkoutStatus(id);
  if (res.ok && res.data.status !== "pending") {
    revalidatePath("/dashboard/billing");
    revalidatePath("/dashboard");
  }
  return done(res, (s) => s);
}

/* ───────── Data export ───────── */
export async function requestExport(): Promise<ActionResult<DataExport>> {
  return done(await exportsApi.create(), (e) => e, ["/dashboard/settings"], "Export requested.");
}
export async function checkExport(id: string): Promise<ActionResult<DataExport>> {
  if (!ID.test(id)) return badInput;
  return done(await exportsApi.get(id), (e) => e);
}

/* ───────── Profile ───────── */
export type ProfileField = "name";
export async function updateProfile(_prev: FormState<ProfileField>, fd: FormData): Promise<FormState<ProfileField>> {
  const name = v.str(fd.get("name"));
  const err = v.name(name);
  if (err) return { status: "error", code: "validation", message: "Please fix the highlighted field.", fieldErrors: { name: err }, values: { name } };
  const res = await profileApi.update({ name });
  if (!res.ok) {
    if (res.code === "unauthorized") await fail(res);
    return { status: "error", code: res.code, message: explain(res).message, fieldErrors: res.fieldErrors, values: { name } };
  }
  revalidatePath("/dashboard", "layout");
  return { status: "success", message: "Profile saved." };
}

export async function resendVerification(): Promise<ActionResult<null>> {
  const supabase = await createSupabaseServer();
  const session = await getSession();
  if (!supabase || !session?.email) return { ok: false, error: { title: "Email service not connected", message: AUTH_NOT_CONFIGURED_MESSAGE, tone: "pending" } };
  const { error } = await supabase.auth.resend({ type: "signup", email: session.email });
  if (error) return { ok: false, error: { title: "Couldn’t send the email", message: error.code === "over_email_send_rate_limit" ? "An email was sent recently. Please wait a few minutes before trying again." : "Please try again shortly.", tone: "warning" } };
  return { ok: true, data: null, message: `Verification email sent to ${session.email}.` };
}

/* ───────── Security (Supabase Auth) ───────── */
export type PasswordField = "password" | "confirm" | "nonce";
export async function changePassword(_prev: FormState<PasswordField>, fd: FormData): Promise<FormState<PasswordField>> {
  const password = typeof fd.get("password") === "string" ? (fd.get("password") as string) : "";
  const confirm = typeof fd.get("confirm") === "string" ? (fd.get("confirm") as string) : "";
  const nonce = v.str(fd.get("nonce"));
  const fieldErrors = v.compact<PasswordField>({ password: v.password(password), confirm: confirm === password ? undefined : "Passwords don’t match.", nonce: undefined });
  if (Object.keys(fieldErrors).length) return { status: "error", code: "validation", message: "Please fix the highlighted fields.", fieldErrors };
  const supabase = await createSupabaseServer();
  if (!supabase) return { status: "error", code: "not_configured", message: AUTH_NOT_CONFIGURED_MESSAGE };
  const { data } = await supabase.auth.getClaims();
  if (!data?.claims) redirect(loginUrl("/dashboard/settings/security", "expired"));
  const { error } = await supabase.auth.updateUser(nonce ? { password, nonce } : { password });
  if (!error) return { status: "success", message: "Password updated. Use your new password next time you log in." };
  if (error.code === "reauthentication_needed")
    return { status: "error", code: "unauthorized", message: "For your security, confirm it’s you: send a verification code to your email, then enter it below.", fieldErrors: { nonce: "Enter the code from your email." } };
  if (error.code === "reauthentication_not_valid") return { status: "error", code: "validation", message: "That code is incorrect or has expired.", fieldErrors: { nonce: "Check the code and try again, or send a new one." } };
  if (error.code === "same_password") return { status: "error", code: "validation", message: "Choose a password you haven’t used for this account.", fieldErrors: { password: "Use a different password." } };
  if (error.code === "weak_password") return { status: "error", code: "validation", message: "Choose a stronger password.", fieldErrors: { password: "This password is too weak." } };
  return { status: "error", code: "unavailable", message: "Your password couldn’t be updated. Please try again shortly." };
}

export async function sendReauthCode(): Promise<ActionResult<null>> {
  const supabase = await createSupabaseServer();
  if (!supabase) return { ok: false, error: { title: "Authentication not connected", message: AUTH_NOT_CONFIGURED_MESSAGE, tone: "pending" } };
  const { error } = await supabase.auth.reauthenticate();
  if (error) return { ok: false, error: { title: "Couldn’t send the code", message: "Please wait a minute and try again.", tone: "warning" } };
  return { ok: true, data: null, message: "Verification code sent to your email." };
}

export async function signOutEverywhere(): Promise<void> {
  const supabase = await createSupabaseServer();
  if (supabase) await supabase.auth.signOut({ scope: "global" });
  redirect("/login?reason=signed_out");
}

export type DeletionField = "confirmEmail";
export async function requestAccountDeletion(_prev: FormState<DeletionField>, fd: FormData): Promise<FormState<DeletionField>> {
  const confirmEmail = v.str(fd.get("confirmEmail")).toLowerCase();
  const session = await getSession();
  if (!session) redirect(loginUrl("/dashboard/settings/security", "expired"));
  if (!session.email || confirmEmail !== session.email.toLowerCase())
    return { status: "error", code: "validation", message: "Type your account email exactly to confirm.", fieldErrors: { confirmEmail: "This doesn’t match your account email." }, values: { confirmEmail } };
  const res = await accountApi.requestDeletion(confirmEmail);
  if (!res.ok) {
    if (res.code === "unauthorized") await fail(res);
    return { status: "error", code: res.code, message: explain(res).message, values: { confirmEmail } };
  }
  const supabase = await createSupabaseServer();
  if (supabase) await supabase.auth.signOut({ scope: "global" });
  redirect("/login?reason=deleted");
}

/* ───────── Support (priority decided by the backend from the real entitlement) ───────── */
export type TicketField = "category" | "subject" | "message" | "instagramAccountId";
const categories: SupportCategory[] = ["connection", "automation", "delivery", "billing", "account", "other"];
export async function submitSupportTicket(_prev: FormState<TicketField>, fd: FormData): Promise<FormState<TicketField>> {
  const values = { category: v.str(fd.get("category")), subject: v.str(fd.get("subject")), message: v.str(fd.get("message")), instagramAccountId: v.str(fd.get("instagramAccountId")) };
  const fieldErrors = v.compact<TicketField>({
    category: categories.includes(values.category as SupportCategory) ? undefined : "Choose a topic.",
    subject: values.subject.length < 4 ? "Add a short subject." : values.subject.length > 120 ? "Keep the subject under 120 characters." : undefined,
    message: v.message(values.message),
    instagramAccountId: !values.instagramAccountId || ID.test(values.instagramAccountId) ? undefined : "Choose an account from the list.",
  });
  if (Object.keys(fieldErrors).length) return { status: "error", code: "validation", message: "Please fix the highlighted fields.", fieldErrors, values };
  const res = await dashboardSupportApi.create({ category: values.category as SupportCategory, subject: values.subject, message: values.message, instagramAccountId: values.instagramAccountId || null });
  if (!res.ok) {
    if (res.code === "unauthorized") await fail(res);
    return { status: "error", code: res.code, message: explain(res).message, values };
  }
  return { status: "success", message: `Request received — reference ${res.data.reference}.${res.data.priority ? " It’s marked as priority because your plan includes priority support." : ""} We’ll reply to your account email.` };
}
