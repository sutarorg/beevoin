import "server-only";
import { cache } from "react";
import { getSession } from "@/lib/auth/session";
import { apiFetchRaw, apiRequest, type Query, type RequestOptions } from "./client";
import type { ApiFailure, ApiResult } from "./types";
import {
  dashboardEndpoints as ep,
  type AccountDeletionResult,
  type Automation,
  type AutomationInput,
  type AutomationPublishResult,
  type AutomationValidateRequest,
  type AutomationValidationResult,
  type MediaEligibility,
  type AutomationQuery,
  type AutomationStatus,
  type AutomationUpdate,
  type BillingInterval,
  type BillingPlan,
  type CheckoutSession,
  type CheckoutStatus,
  type DashboardSupportRequest,
  type DataExport,
  type DeliveryEvent,
  type DeliveryOutcome,
  type ReplyRetryResult,
  type DisconnectResult,
  type InstagramAccount,
  type Me,
  type MediaPage,
  type MediaRefreshResult,
  type Overview,
  type Paged,
  type Payment,
  type PlanChangeResult,
  type PlanId,
  type Profile,
  type Subscription,
  type SupportTicket,
  type Usage,
} from "./dashboard-contracts";

const NO_SESSION: ApiFailure = { ok: false, code: "unauthorized", message: "Your session has ended. Please log in again." };

/** Every dashboard call goes through here: it attaches the verified session token or fails as unauthorized. */
async function authed<T>(path: string, init: Omit<RequestOptions, "token"> = {}): Promise<ApiResult<T>> {
  const session = await getSession();
  if (!session) return NO_SESSION;
  return apiRequest<T>(path, { ...init, token: session.accessToken });
}
const get = <T,>(path: string, query?: Query) => authed<T>(path, { method: "GET", query });

export const profileApi = {
  me: cache(() => get<Me>(ep.me)),
  update: (body: { name: string }) => authed<Profile>(ep.me, { method: "PATCH", body }),
};

export const overviewApi = {
  get: cache(() => get<Overview>(ep.overview)),
  usage: cache(() => get<Usage | null>(ep.usage)),
};

export const instagramApi = {
  list: cache(() => get<InstagramAccount[]>(ep.instagramAccounts)),
  /** `returnTo` is a same-origin dashboard path the backend sends the user back to after OAuth (allowlisted server-side). */
  startOAuth: (reconnectAccountId?: string, returnTo?: string) =>
    authed<{ authorizationUrl: string }>(ep.instagramOAuthStart, { body: { reconnectAccountId: reconnectAccountId ?? null, returnTo: returnTo ?? null } }),
  completeOAuth: (body: { state: string; code: string | null; error: "access_denied" | null }) =>
    authed<{ accountId: string | null; returnTo: string; status: "success" | "cancelled" }>(ep.instagramOAuthCallback, { body }),
  refresh: (id: string) => authed<InstagramAccount>(ep.instagramRefresh(id)),
  disconnect: (id: string) => authed<DisconnectResult>(ep.instagramAccount(id), { method: "DELETE" }),
  media: (id: string, cursor?: string) => get<MediaPage>(ep.instagramMedia(id), { cursor }),
  /** Fresh eligibility check of one media item (existence, ownership, type, comments, Reels capability). */
  mediaEligibility: (id: string, mediaId: string) => get<MediaEligibility>(ep.instagramMediaItem(id, mediaId)),
  refreshMedia: (id: string) => authed<MediaRefreshResult>(ep.instagramMediaRefresh(id)),
};

export const automationsApi = {
  list: (q: AutomationQuery) => get<Paged<Automation>>(ep.automations, { ...q }),
  get: cache((id: string) => get<Automation>(ep.automation(id))),
  validate: (body: AutomationValidateRequest) => authed<AutomationValidationResult>(ep.automationValidate, { body }),
  create: (body: AutomationInput) => authed<AutomationPublishResult>(ep.automations, { body }),
  update: (id: string, body: AutomationUpdate) => authed<AutomationPublishResult>(ep.automation(id), { method: "PUT", body }),
  /** Outcome of an earlier create/update by its requestKey. 404 → that request never committed. */
  request: (requestKey: string) => get<AutomationPublishResult>(ep.automationRequest(requestKey)),
  setStatus: (id: string, status: Exclude<AutomationStatus, "draft">, version: number) =>
    authed<Automation>(ep.automationStatus(id), { body: { status, version } }),
  remove: (id: string) => authed<null>(ep.automation(id), { method: "DELETE" }),
  deliveries: (id: string, q: { outcome?: DeliveryOutcome; page?: number; pageSize?: number }) =>
    get<Paged<DeliveryEvent>>(ep.automationDeliveries(id), { ...q }),
  retryDeliveries: (id: string) => authed<ReplyRetryResult>(ep.automationDeliveriesRetry(id), { method: "POST" }),
};

export const billingApi = {
  plans: cache(() => get<BillingPlan[]>(ep.plans)),
  subscription: cache(() => get<Subscription | null>(ep.subscription)),
  refresh: () => authed<Subscription | null>(ep.subscriptionRefresh),
  checkout: (plan: PlanId, interval: BillingInterval) => authed<CheckoutSession>(ep.checkout, { body: { plan, interval } }),
  checkoutStatus: (id: string) => get<CheckoutStatus>(ep.checkoutStatus(id)),
  change: (plan: PlanId, interval: BillingInterval) => authed<PlanChangeResult>(ep.subscriptionChange, { body: { plan, interval } }),
  cancel: () => authed<Subscription>(ep.subscriptionCancel),
  resume: () => authed<Subscription>(ep.subscriptionResume),
  updatePaymentMethod: () => authed<{ url: string }>(ep.paymentMethodUpdate),
  payments: (page = 1, pageSize = 10) => get<Paged<Payment>>(ep.payments, { page, pageSize }),
  paymentDocument: (id: string, kind: "invoice" | "receipt") => get<{ url: string }>(ep.paymentDocument(id, kind)),
};

export const exportsApi = {
  list: cache(() => get<DataExport[]>(ep.exports)),
  create: () => authed<DataExport>(ep.exports),
  get: (id: string) => get<DataExport>(ep.exportItem(id)),
  /** Streams the file through this app so tokens and storage URLs never reach the browser. */
  download: async (id: string) => {
    const session = await getSession();
    if (!session) return NO_SESSION;
    return apiFetchRaw(ep.exportDownload(id), session.accessToken);
  },
};

export const dashboardSupportApi = {
  create: (body: DashboardSupportRequest) => authed<SupportTicket>(ep.supportTickets, { body }),
};

export const accountApi = {
  requestDeletion: (confirmEmail: string) => authed<AccountDeletionResult>(ep.accountDeletion, { body: { confirmEmail } }),
};
