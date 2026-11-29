import type { Tone } from "@/components/dashboard/ui";
import type {
  AccountType, AutomationIssueCode, AutomationStatus, ConnectionStatus, DeliveryEvent, DeliveryOutcome, DeliveryReason,
  ExportStatus, MediaType, Payment, PaymentState, PermissionStatus, Subscription, SubscriptionStatus,
} from "@/lib/api/dashboard-contracts";
import { getPlan } from "@/content/pricing";

type L = { label: string; tone: Tone };

export const automationStatus: Record<AutomationStatus, L> = {
  active: { label: "Active", tone: "success" },
  paused: { label: "Paused", tone: "warning" },
  draft: { label: "Draft", tone: "neutral" },
};

export const connectionStatus: Record<ConnectionStatus, L> = {
  connected: { label: "Connected", tone: "success" },
  needs_reconnect: { label: "Reconnect needed", tone: "danger" },
  disconnected: { label: "Disconnected", tone: "danger" },
};

export const permissionStatus: Record<PermissionStatus, L> = {
  granted: { label: "Permissions granted", tone: "success" },
  missing: { label: "Permissions missing", tone: "danger" },
  expired: { label: "Permission expired", tone: "danger" },
};

export const accountType: Record<AccountType, string> = {
  business: "Business account",
  creator: "Creator account",
  professional: "Professional account",
  personal: "Personal account",
  unknown: "Account type unknown",
};

export const subscriptionStatus: Record<SubscriptionStatus, L> = {
  pending: { label: "Awaiting payment confirmation", tone: "warning" },
  active: { label: "Active", tone: "success" },
  on_hold: { label: "On hold — payment failed", tone: "danger" },
  cancelled: { label: "Cancelled", tone: "neutral" },
  failed: { label: "Payment failed", tone: "danger" },
  expired: { label: "Expired", tone: "neutral" },
};

export const paymentState: Record<PaymentState, L> = {
  paid: { label: "Paid", tone: "success" },
  failed: { label: "Failed", tone: "danger" },
  pending: { label: "Pending", tone: "warning" },
  none: { label: "No payment yet", tone: "neutral" },
};

export const paymentStatus: Record<Payment["status"], L> = {
  succeeded: { label: "Paid", tone: "success" },
  failed: { label: "Failed", tone: "danger" },
  pending: { label: "Pending", tone: "warning" },
};

export const deliveryOutcome: Record<DeliveryOutcome, L> = {
  sent: { label: "Sent", tone: "success" },
  skipped: { label: "Skipped", tone: "neutral" },
  not_sent: { label: "Not sent", tone: "danger" },
};

export const deliveryReason: Record<DeliveryReason, string> = {
  keyword_not_matched: "Comment didn’t contain a keyword",
  own_comment: "Comment was from your own account",
  already_replied: "This comment already received its private reply",
  reply_window_expired: "Instagram’s 7-day reply window had passed",
  reply_allowance_reached: "Monthly private-reply allowance was used up",
  automation_paused: "Automation was paused",
  permission_missing: "Instagram permission missing or expired",
  recipient_unavailable: "Recipient can’t receive messages",
  instagram_error: "Instagram didn’t accept the message",
  rate_limited: "Instagram asked Beevo to slow down",
  subscription_inactive: "Subscription wasn’t active",
  reels_not_supported: "Reels aren’t supported yet",
  account_over_allowance: "Account is over your plan’s Instagram account limit",
  outcome_unknown: "Instagram didn’t confirm delivery in time. It may have arrived; Beevo won’t resend, to avoid a duplicate",
  marked_not_delivered: "Instagram didn’t confirm delivery, and our team confirmed it wasn’t delivered. It doesn’t count towards your allowance and won’t be resent",
};

/**
 * Badge for one delivery. An unconfirmed send (reason outcome_unknown) is filtered under "Not sent" but must not be
 * labelled as definitely not sent: the message may have reached the person (B-005).
 */
export function deliveryBadge(e: Pick<DeliveryEvent, "outcome" | "reason">): L {
  if (e.reason === "outcome_unknown") return { label: "Unconfirmed", tone: "warning" };
  return deliveryOutcome[e.outcome];
}

export const exportStatus: Record<ExportStatus, L> = {
  queued: { label: "Queued", tone: "warning" },
  processing: { label: "Preparing", tone: "warning" },
  ready: { label: "Ready", tone: "success" },
  failed: { label: "Failed", tone: "danger" },
  expired: { label: "Expired", tone: "neutral" },
};

export const mediaType: Record<MediaType, string> = { image: "Photo post", carousel: "Carousel post", video: "Video post", reel: "Reel" };

export const issueTitle: Record<AutomationIssueCode, string> = {
  account_disconnected: "Instagram account disconnected",
  permission_expired: "Instagram permission expired",
  media_unavailable: "Selected post unavailable",
  media_unsupported: "Selected post type not supported",
  subscription_inactive: "Subscription not active",
  automation_limit_reached: "Active automation limit reached",
  reply_allowance_reached: "Monthly reply allowance used",
};

/** True only when the plan can actually run automations. */
export function subscriptionUsable(s: Subscription | null | undefined): boolean {
  return Boolean(s && s.status === "active");
}

export function planLabel(s: Subscription | null | undefined): { label: string; tone: Tone } {
  if (!s) return { label: "No plan", tone: "neutral" };
  const name = getPlan(s.plan)?.name ?? s.plan;
  return { label: `${name} · ${subscriptionStatus[s.status].label.split(" — ")[0]}`, tone: subscriptionStatus[s.status].tone };
}
