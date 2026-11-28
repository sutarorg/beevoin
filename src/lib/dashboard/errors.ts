import type { ApiErrorCode } from "@/lib/api/types";

/** A customer-facing explanation of a failed request, with the next useful step. Never the raw backend text alone. */
export interface Explained {
  title: string;
  message: string;
  action?: { label: string; href: string };
  /** True when retrying the same request may succeed. */
  retry?: boolean;
  tone: "error" | "warning" | "pending";
  /** Backend correlation ID, shown so the failure can be traced in logs. */
  reference?: string;
}

export interface FailureLike { code: ApiErrorCode; message: string; reason?: string }

const byReason: Record<string, Omit<Explained, "tone"> & { tone?: Explained["tone"] }> = {
  version_conflict: { title: "This automation changed elsewhere", message: "Someone (or another tab) saved a newer version. Reload to see the latest settings, then make your change again.", retry: false },
  account_disconnected: { title: "Instagram account disconnected", message: "Beevo can’t use this account until it’s reconnected. Automations on it aren’t sending private replies.", action: { label: "Reconnect account", href: "/dashboard/instagram" } },
  permission_expired: { title: "Instagram permission expired", message: "Instagram needs you to approve Beevo’s access again before private replies can be sent.", action: { label: "Reconnect account", href: "/dashboard/instagram" } },
  permission_missing: { title: "Permission not granted", message: "A required Instagram permission wasn’t approved. Reconnect and allow all requested permissions.", action: { label: "Reconnect account", href: "/dashboard/instagram" } },
  media_unavailable: { title: "Post no longer available", message: "The selected post was deleted, archived or can’t be read. Choose another post for this automation.", tone: "warning" },
  media_unsupported: { title: "This post type isn’t supported", message: "Choose an eligible post. Reels are only available once Beevo has verified the official flow for your account.", tone: "warning" },
  reels_not_supported: { title: "Reels aren’t available yet", message: "Beevo hasn’t verified the official Reels flow for this account, so choose a post instead.", tone: "warning" },
  subscription_inactive: { title: "Subscription not active", message: "Automations can only run with an active plan. Check your billing to continue.", action: { label: "Go to billing", href: "/dashboard/billing" } },
  automation_limit_reached: { title: "Active automation limit reached", message: "Your plan’s active automation allowance is in use. Pause another automation or change plan, then try again.", action: { label: "View plans", href: "/dashboard/billing#plans" }, tone: "warning" },
  account_limit_reached: { title: "Instagram account limit reached", message: "Your plan’s Instagram account allowance is in use. Disconnect an account or change plan to add another.", action: { label: "View plans", href: "/dashboard/billing#plans" }, tone: "warning" },
  reply_allowance_reached: { title: "Monthly private-reply allowance used", message: "No more private replies can be sent until your billing month resets, unless you change plan.", action: { label: "View plans", href: "/dashboard/billing#plans" }, tone: "warning" },
  not_professional_account: { title: "Professional account required", message: "Switch the Instagram account to a Business or Creator account in the Instagram app, then connect it again." },
  account_already_connected: { title: "Account already connected", message: "This Instagram account is already connected to a Beevo customer account. Disconnect it there first." },
  export_not_eligible: { title: "Data export isn’t included in your plan", message: "Data export is available on Growth and Pro.", action: { label: "View plans", href: "/dashboard/billing#plans" }, tone: "warning" },
  export_in_progress: { title: "An export is already being prepared", message: "Wait for the current export to finish before requesting another.", tone: "warning" },
  export_expired: { title: "This export has expired", message: "Download links are temporary. Request a new export.", tone: "warning" },
  payment_failed: { title: "Payment didn’t go through", message: "Your payment provider declined or couldn’t complete the charge. Try again or use another payment method.", action: { label: "Go to billing", href: "/dashboard/billing" } },
  same_plan: { title: "You’re already on this plan", message: "Choose a different plan or billing interval.", tone: "warning" },
  no_subscription: { title: "No active subscription", message: "Choose a plan to start checkout.", action: { label: "View plans", href: "/dashboard/billing#plans" }, tone: "warning" },
  automation_invalid: { title: "Some settings need attention", message: "Beevo checked this automation and found settings that must be fixed first. Nothing was published.", tone: "warning" },
  automation_conflict: { title: "Another automation would reply to the same comments", message: "One comment can only ever get one private reply. Change the trigger or keywords, or pause the other automation.", tone: "warning" },
  comments_disabled: { title: "Comments are turned off on this post", message: "Turn comments on in Instagram or choose another post.", tone: "warning" },
  meta_sending_unavailable: { title: "Instagram isn’t accepting private replies right now", message: "Instagram reported that this account can’t send private replies at the moment. Reconnect the account or try again later.", action: { label: "Instagram accounts", href: "/dashboard/instagram" } },
  request_key_reused: { title: "That request was already used", message: "Reload the page and try again. Nothing new was published.", retry: false },
  invalid_confirmation: { title: "Confirmation didn’t match", message: "Type your account email exactly as shown to confirm." },
};

export function explain(f: FailureLike): Explained {
  if (f.code === "not_configured") return { title: "Beevo service not connected yet", message: "This dashboard can’t load real data until the Beevo service is connected. Nothing was sent or saved.", tone: "pending" };
  const r = f.reason ? byReason[f.reason] : undefined;
  if (r) return { tone: "error", ...r };
  switch (f.code) {
    case "unauthorized": return { title: "Session ended", message: "Please log in again to continue.", action: { label: "Log in", href: "/login?reason=expired" }, tone: "error" };
    case "forbidden": return { title: "You don’t have access to this", message: "This item belongs to a different Beevo account, or your plan doesn’t include it.", action: { label: "Back to overview", href: "/dashboard" }, tone: "error" };
    case "not_found": return { title: "Not found", message: "This item doesn’t exist or is no longer available.", action: { label: "Back to overview", href: "/dashboard" }, tone: "error" };
    case "payment_required": return { tone: "error", ...byReason.subscription_inactive };
    case "rate_limited": return { title: "Too many requests", message: "Please wait a moment and try again.", retry: true, tone: "warning" };
    case "unavailable": return { title: "Beevo is temporarily unavailable", message: "We couldn’t reach the service, so nothing was changed. Please try again in a moment.", retry: true, tone: "error" };
    case "validation": return { title: "Check the highlighted fields", message: f.message, tone: "error" };
    case "conflict": return { title: "That couldn’t be completed", message: f.message, tone: "error" };
    default: return { title: "Something went wrong", message: "That didn’t work. Please try again.", retry: true, tone: "error" };
  }
}
