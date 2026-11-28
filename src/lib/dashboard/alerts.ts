import type { DashboardAlert } from "@/lib/api/dashboard-contracts";
import { fmtDate } from "./format";

export interface AlertCopy { title: string; message: string; action?: { label: string; href: string }; tone: "error" | "warning" | "info" }

/** Consistent customer copy for backend alert kinds. */
export function alertCopy(a: DashboardAlert): AlertCopy {
  const acct = a.accountUsername ? `@${a.accountUsername}` : "An Instagram account";
  const tone = a.severity === "critical" ? "error" : a.severity === "warning" ? "warning" : "info";
  switch (a.kind) {
    case "account_disconnected":
      return { tone, title: `${acct} is disconnected`, message: "Automations on this account aren’t sending private replies until you reconnect it.", action: { label: "Reconnect", href: "/dashboard/instagram" } };
    case "permission_expired":
      return { tone, title: `Instagram permission expired for ${acct}`, message: "Approve Beevo’s access again so private replies can continue.", action: { label: "Reconnect", href: "/dashboard/instagram" } };
    case "payment_failed":
      return { tone, title: "Your last payment failed", message: "Update your payment so your automations keep running. Nothing has been deleted.", action: { label: "Go to billing", href: "/dashboard/billing" } };
    case "subscription_inactive":
      return { tone, title: "Your subscription isn’t active", message: "Automations are paused by the system until a plan is active.", action: { label: "Choose a plan", href: "/dashboard/billing#plans" } };
    case "subscription_ending":
      return { tone, title: `Your plan ends on ${fmtDate(a.date)}`, message: "You cancelled renewal. Automations stop after that date unless you keep your subscription.", action: { label: "Manage billing", href: "/dashboard/billing" } };
    case "reply_allowance_low":
      return { tone, title: "You’ve used most of this month’s private replies", message: "When the allowance is used up, no more private replies are sent until your billing month resets.", action: { label: "View usage", href: "/dashboard/billing" } };
    case "reply_allowance_reached":
      return { tone, title: "This month’s private-reply allowance is used up", message: "No more private replies will be sent until your billing month resets, unless you change plan.", action: { label: "View plans", href: "/dashboard/billing#plans" } };
    case "automation_limit_reached":
      return { tone, title: "All active automation slots are in use", message: "Pause an automation or change plan to activate another.", action: { label: "Manage automations", href: "/dashboard/automations" } };
    case "media_unavailable":
      return { tone, title: `“${a.automationName ?? "An automation"}” can’t find its post`, message: "The post was deleted, archived or became unavailable. Choose another post.", action: a.automationId ? { label: "Choose another post", href: `/dashboard/automations/${a.automationId}?edit=1&step=content` } : undefined };
    case "email_unverified":
      return { tone, title: "Confirm your email address", message: "We’ll use it for billing receipts and important account notices.", action: { label: "Profile settings", href: "/dashboard/settings/profile" } };
  }
}
