import "server-only";
import { cache } from "react";
import { getSession } from "@/lib/auth/session";
import { apiRequest, apiRequestMultipart, type Query, type RequestOptions } from "./client";
import type { ApiFailure, ApiResult } from "./types";
import {
  adminEndpoints as ep,
  type AdminCustomer,
  type AdminCustomerDetail,
  type AdminOperationRequest,
  type AdminOperationResult,
  type AdminOverview,
  type AdminPayment,
  type AdminSession,
  type AdminSubscription,
  type AuditEntry,
  type AuditQuery,
  type AutomationLogDetail,
  type ReconcileResult,
  type ResolveNotSentResult,
  type AutomationLogEvent,
  type CustomerQuery,
  type CustomerTestimonial,
  type IntegrationCheck,
  type IntegrationKey,
  type IntegrationReport,
  type LogQuery,
  type Paged,
  type PaymentQuery,
  type SubscriptionQuery,
  type Testimonial,
  type TestimonialQuery,
  type TestimonialSummary,
  type TestimonialTransitionRequest,
  type TestimonialConsentRequest,
} from "./admin-contracts";

const NO_SESSION: ApiFailure = { ok: false, code: "unauthorized", message: "Your session has ended. Please log in again." };

/** Every admin call carries the verified Supabase token. The backend decides whether this user is an admin. */
async function authed<T>(path: string, init: Omit<RequestOptions, "token"> = {}): Promise<ApiResult<T>> {
  const session = await getSession();
  if (!session) return NO_SESSION;
  return apiRequest<T>(path, { ...init, token: session.accessToken });
}
const get = <T,>(path: string, query?: object) => authed<T>(path, { method: "GET", query: query as Query });
async function multipart<T>(path: string, form: FormData): Promise<ApiResult<T>> {
  const session = await getSession();
  if (!session) return NO_SESSION;
  return apiRequestMultipart<T>(path, form, session.accessToken);
}

export const adminApi = {
  /** Cached per request: the layout and the page share one authorisation check. */
  session: cache(() => get<AdminSession>(ep.session)),
  overview: () => get<AdminOverview>(ep.overview),
  customers: (q: CustomerQuery) => get<Paged<AdminCustomer>>(ep.customers, q),
  customer: (id: string) => get<AdminCustomerDetail>(ep.customer(id)),
  operate: (id: string, body: AdminOperationRequest) => authed<AdminOperationResult>(ep.customerOperation(id), { body }),
  subscriptions: (q: SubscriptionQuery) => get<Paged<AdminSubscription>>(ep.subscriptions, q),
  payments: (q: PaymentQuery) => get<Paged<AdminPayment>>(ep.payments, q),
  logs: (q: LogQuery) => get<Paged<AutomationLogEvent>>(ep.automationLogs, q),
  log: (id: string) => get<AutomationLogDetail>(ep.automationLog(id)),
  reconcileReply: (id: string) => authed<ReconcileResult>(ep.automationLogReconcile(id), { method: "POST" }),
  resolveReplyNotSent: (id: string, reason: string) => authed<ResolveNotSentResult>(ep.automationLogResolve(id), { body: { reason } }),
  integrations: () => get<IntegrationReport>(ep.integrations),
  recheck: (key: IntegrationKey, requestKey: string) => authed<IntegrationCheck>(ep.integrationCheck(key), { body: { requestKey } }),
  testimonials: (q: TestimonialQuery) => get<Paged<TestimonialSummary>>(ep.testimonials, q),
  testimonial: (id: string) => get<Testimonial>(ep.testimonial(id)),
  recordTestimonial: (form: FormData) => multipart<Testimonial>(ep.testimonials, form),
  transition: (id: string, body: TestimonialTransitionRequest) => authed<Testimonial>(ep.testimonialTransition(id), { body }),
  addEvidence: (id: string, form: FormData) => multipart<Testimonial>(ep.testimonialEvidence(id), form),
  auditLogs: (q: AuditQuery) => get<Paged<AuditEntry>>(ep.auditLogs, q),
  auditLog: (id: string) => get<AuditEntry>(ep.auditLog(id)),
};

/** Customer-side testimonial calls (dashboard). */
export const testimonialsApi = {
  mine: () => get<CustomerTestimonial[]>(ep.myTestimonials),
  submit: (form: FormData) => multipart<CustomerTestimonial>(ep.myTestimonials, form),
  consent: (id: string, body: TestimonialConsentRequest) => authed<CustomerTestimonial>(ep.myTestimonialConsent(id), { body }),
};
