"use server";

import { redirect } from "next/navigation";
import type { FormState } from "@/lib/api/types";
import { getPlan, type BillingInterval, type PlanId } from "@/content/pricing";
import * as v from "@/lib/api/validation";
import { createSupabaseServer } from "@/lib/supabase/server";
import { AUTH_NOT_CONFIGURED_MESSAGE } from "@/lib/supabase/config";
import { safeNext } from "@/lib/auth/redirect";
import { site } from "@/lib/site";
import { authFailure } from "@/lib/auth/auth-errors";

/**
 * Authentication runs on Supabase Auth. Passwords go straight from this server action to Supabase
 * and are never stored or logged by Beevo.
 */
const notConfigured = { status: "error", code: "not_configured", message: AUTH_NOT_CONFIGURED_MESSAGE } as const;


export type LoginField = "email" | "password";
export async function login(_prev: FormState<LoginField>, fd: FormData): Promise<FormState<LoginField>> {
  const values = { email: v.str(fd.get("email")) };
  const password = typeof fd.get("password") === "string" ? (fd.get("password") as string) : "";
  const fieldErrors = v.compact<LoginField>({ email: v.email(values.email), password: password ? undefined : "Enter your password." });
  if (Object.keys(fieldErrors).length) return { status: "error", code: "validation", message: "Please fix the highlighted fields.", fieldErrors, values };
  const supabase = await createSupabaseServer();
  if (!supabase) return { ...notConfigured, values };
  const { error } = await supabase.auth.signInWithPassword({ email: values.email, password });
  if (error) return { status: "error", ...authFailure(error), values };
  redirect(safeNext(v.str(fd.get("next"))));
}

export type SignupField = "name" | "email" | "password" | "plan" | "billing" | "terms";
export async function signup(_prev: FormState<SignupField>, fd: FormData): Promise<FormState<SignupField>> {
  const base = { name: v.str(fd.get("name")), email: v.str(fd.get("email")), plan: v.str(fd.get("plan")), billing: v.str(fd.get("billing")) };
  const password = typeof fd.get("password") === "string" ? (fd.get("password") as string) : "";
  const terms = v.str(fd.get("terms"));
  const values = { ...base, terms };
  const fieldErrors = v.compact<SignupField>({
    name: v.name(values.name),
    email: v.email(values.email),
    password: v.password(password),
    plan: getPlan(values.plan as PlanId) ? undefined : "Choose a plan.",
    billing: values.billing === "monthly" || values.billing === "annual" ? undefined : "Choose monthly or annual billing.",
    terms: terms ? undefined : "You need to accept the Terms of Service and Privacy Policy to continue.",
  });
  if (Object.keys(fieldErrors).length) return { status: "error", code: "validation", message: "Please fix the highlighted fields.", fieldErrors, values };
  const supabase = await createSupabaseServer();
  if (!supabase) return { ...notConfigured, values };

  const plan = values.plan as PlanId;
  const interval = values.billing as BillingInterval;
  // After confirming their email, customers land on billing with the chosen plan preselected for checkout.
  const next = `/dashboard/billing?plan=${plan}&interval=${interval}`;
  const { data, error } = await supabase.auth.signUp({
    email: values.email,
    password,
    options: {
      emailRedirectTo: `${site.url}/auth/confirm?next=${encodeURIComponent(next)}`,
      data: { full_name: values.name, terms_accepted_at: new Date().toISOString(), plan_intent: plan, interval_intent: interval },
    },
  });
  if (error) return { status: "error", ...authFailure(error), values };
  if (data.session) redirect(next); // email confirmation disabled in Supabase → signed in immediately
  // Same message whether or not the email was already registered (Supabase doesn't reveal it either).
  return { status: "success", message: `Check ${values.email} for a confirmation link. After confirming, you’ll choose how to pay for your ${getPlan(plan)!.name} plan.` };
}

export type ForgotField = "email";
export async function forgotPassword(_prev: FormState<ForgotField>, fd: FormData): Promise<FormState<ForgotField>> {
  const values = { email: v.str(fd.get("email")) };
  const err = v.email(values.email);
  if (err) return { status: "error", code: "validation", message: "Please fix the highlighted field.", fieldErrors: { email: err }, values };
  const supabase = await createSupabaseServer();
  if (!supabase) return { ...notConfigured, values };
  const { error } = await supabase.auth.resetPasswordForEmail(values.email, { redirectTo: `${site.url}/auth/confirm?next=/reset-password` });
  if (error && (error.code === "over_email_send_rate_limit" || error.code === "over_request_rate_limit")) return { status: "error", ...authFailure(error), values };
  if (error && (error.status ?? 500) >= 500) return { status: "error", ...authFailure(error), values };
  // Same message whether or not the account exists, to avoid revealing registered emails.
  return { status: "success", message: "If an account exists for that email, a reset link is on its way. Check your inbox and spam folder." };
}

export type ResetField = "password" | "confirm";
/** Runs inside the short-lived recovery session created by /auth/confirm. */
export async function resetPassword(_prev: FormState<ResetField>, fd: FormData): Promise<FormState<ResetField>> {
  const password = typeof fd.get("password") === "string" ? (fd.get("password") as string) : "";
  const confirm = typeof fd.get("confirm") === "string" ? (fd.get("confirm") as string) : "";
  const fieldErrors = v.compact<ResetField>({ password: v.password(password), confirm: confirm === password ? undefined : "Passwords don’t match." });
  if (Object.keys(fieldErrors).length) return { status: "error", code: "validation", message: "Please fix the highlighted fields.", fieldErrors };
  const supabase = await createSupabaseServer();
  if (!supabase) return notConfigured;
  const { data } = await supabase.auth.getClaims();
  if (!data?.claims) return { status: "error", code: "unauthorized", message: "This reset link has expired or was already used. Request a new one." };
  const { error } = await supabase.auth.updateUser({ password });
  if (error) return { status: "error", ...authFailure(error) };
  return { status: "success", message: "Your password has been updated." };
}

export async function logout(): Promise<void> {
  const supabase = await createSupabaseServer();
  if (supabase) await supabase.auth.signOut({ scope: "local" });
  redirect("/login?reason=signed_out");
}

export type ResendField = "email";
/**
 * B-010: sends a fresh signup confirmation link (Supabase `auth.resend`). Same message whether or not the email
 * exists or is already confirmed. The link lands on billing, where the customer picks a plan.
 */
export async function resendConfirmation(_prev: FormState<ResendField>, fd: FormData): Promise<FormState<ResendField>> {
  const values = { email: v.str(fd.get("email")) };
  const err = v.email(values.email);
  if (err) return { status: "error", code: "validation", message: "Enter the email you signed up with.", fieldErrors: { email: err }, values };
  const supabase = await createSupabaseServer();
  if (!supabase) return { ...notConfigured, values };
  const { error } = await supabase.auth.resend({ type: "signup", email: values.email, options: { emailRedirectTo: `${site.url}/auth/confirm?next=${encodeURIComponent("/dashboard/billing")}` } });
  if (error && (error.code === "over_email_send_rate_limit" || error.code === "over_request_rate_limit")) return { status: "error", code: "rate_limited", message: "A link was sent very recently. Wait a minute, check your inbox and spam folder, then try again.", values };
  if (error && (error.status ?? 500) >= 500) return { status: "error", ...authFailure(error), values };
  return { status: "success", message: `If ${values.email} still needs confirming, a new link is on its way. It works for one hour.` };
}
