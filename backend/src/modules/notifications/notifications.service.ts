import { Inject, Injectable } from "@nestjs/common";
import { APP_CONFIG, type AppConfig } from "../../common/config.js";
import { Db, isUniqueViolation } from "../../common/db.js";
import { fetchWithTimeout, HTTP_FETCH, type FetchLike } from "../../common/http-client.js";
import { log } from "../../common/logger.js";

/**
 * Transactional email through Resend, sent inline (no queue). Each message has a dedupe key: it is recorded in
 * app.email_log before sending and passed to Resend as the Idempotency-Key, so a retried request never sends twice.
 * A failed email never fails the business operation that triggered it; it is logged as `failed`.
 * Auth emails (confirm signup, reset password, change email) are sent by Supabase Auth via its SMTP setting.
 */
export type Template =
  | "account_needs_reconnect"
  | "subscription_activated"
  | "payment_succeeded"
  | "payment_failed"
  | "subscription_cancel_scheduled"
  | "subscription_ended"
  | "plan_changed"
  | "reply_allowance_low"
  | "reply_allowance_reached"
  | "support_ticket_received"
  | "support_ticket_internal"
  | "contact_received"
  | "contact_internal"
  | "data_export_ready"
  | "account_deleted"
  | "testimonial_action_needed";

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c] ?? c);

interface Message { subject: string; lines: string[]; cta?: { label: string; path: string } }

@Injectable()
export class NotificationsService {
  constructor(
    private readonly db: Db,
    @Inject(APP_CONFIG) private readonly config: AppConfig,
    @Inject(HTTP_FETCH) private readonly http: FetchLike,
  ) {}

  get configured() {
    return this.config.resend !== null;
  }

  /** Sends once per dedupeKey. Returns the outcome; never throws. */
  async send(opts: { dedupeKey: string; template: Template; to: string; userId?: string | null; message: Message; replyTo?: string }): Promise<"sent" | "failed" | "skipped" | "duplicate"> {
    try {
      await this.db.system.emailLog.create({ data: { dedupeKey: opts.dedupeKey, template: opts.template, userId: opts.userId ?? null, status: "pending" } });
    } catch (e) {
      if (isUniqueViolation(e)) return "duplicate";
      log.error("email.log_failed", { template: opts.template, error: e instanceof Error ? e : String(e) });
      return "failed";
    }
    const resend = this.config.resend;
    if (!resend) {
      await this.db.system.emailLog.update({ where: { dedupeKey: opts.dedupeKey }, data: { status: "skipped", errorCode: "not_configured" } });
      return "skipped";
    }
    const { subject, html, text } = this.render(opts.message);
    try {
      const res = await fetchWithTimeout(
        this.http,
        `${this.config.providers.resend}/emails`,
        {
          method: "POST",
          headers: { authorization: `Bearer ${resend.apiKey}`, "content-type": "application/json", "idempotency-key": opts.dedupeKey.slice(0, 256) },
          body: JSON.stringify({ from: resend.from, to: [opts.to], subject, html, text, reply_to: opts.replyTo, tags: [{ name: "template", value: opts.template }] }),
        },
        6_000,
      );
      const body = (await res.json().catch(() => null)) as { id?: string; name?: string } | null;
      if (!res.ok || !body?.id) {
        await this.db.system.emailLog.update({ where: { dedupeKey: opts.dedupeKey }, data: { status: "failed", errorCode: `${res.status}:${body?.name ?? "error"}`.slice(0, 80) } });
        log.warn("email.failed", { template: opts.template, status: res.status });
        return "failed";
      }
      await this.db.system.emailLog.update({ where: { dedupeKey: opts.dedupeKey }, data: { status: "sent", providerMessageId: body.id } });
      return "sent";
    } catch (e) {
      await this.db.system.emailLog.update({ where: { dedupeKey: opts.dedupeKey }, data: { status: "failed", errorCode: e instanceof Error ? e.name.slice(0, 80) : "error" } }).catch(() => undefined);
      log.warn("email.failed", { template: opts.template, error: e instanceof Error ? e.name : "error" });
      return "failed";
    }
  }

  render(m: Message): { subject: string; html: string; text: string } {
    const url = m.cta ? `${this.config.webAppUrl}${m.cta.path}` : null;
    const html = `<!doctype html><html><body style="margin:0;background:#f7f7f5;font-family:-apple-system,Segoe UI,Roboto,Arial,sans-serif;color:#1c1917">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr><td align="center" style="padding:32px 16px">
<table role="presentation" width="100%" style="max-width:560px;background:#ffffff;border-radius:12px;padding:32px" cellpadding="0" cellspacing="0">
<tr><td style="font-size:20px;font-weight:700;padding-bottom:16px">Beevo</td></tr>
${m.lines.map((l) => `<tr><td style="font-size:15px;line-height:1.6;padding-bottom:12px">${esc(l)}</td></tr>`).join("")}
${url && m.cta ? `<tr><td style="padding:8px 0 16px"><a href="${esc(url)}" style="display:inline-block;background:#1c1917;color:#ffffff;text-decoration:none;padding:12px 20px;border-radius:8px;font-weight:600">${esc(m.cta.label)}</a></td></tr>` : ""}
<tr><td style="font-size:12px;color:#78716c;padding-top:16px;border-top:1px solid #e7e5e4">You’re receiving this service email because of activity on your Beevo account.</td></tr>
</table></td></tr></table></body></html>`;
    const text = [...m.lines, ...(url && m.cta ? ["", `${m.cta.label}: ${url}`] : [])].join("\n");
    return { subject: m.subject, html, text };
  }

  private async recipient(userId: string): Promise<{ email: string; name: string | null } | null> {
    const p = await this.db.system.profile.findUnique({ where: { id: userId }, select: { email: true, name: true } });
    return p?.email ? p : null;
  }

  private async toUser(userId: string, dedupeKey: string, template: Template, message: Message) {
    const r = await this.recipient(userId);
    if (!r) return "skipped" as const;
    return this.send({ dedupeKey, template, to: r.email, userId, message: { ...message, lines: [`Hi ${r.name ?? "there"},`, ...message.lines] } });
  }

  accountNeedsReconnect(userId: string, username: string, accountId: string) {
    const day = new Date().toISOString().slice(0, 10);
    return this.toUser(userId, `reconnect:${accountId}:${day}`, "account_needs_reconnect", {
      subject: `Reconnect @${username} to keep your automations running`,
      lines: [`Instagram stopped accepting Beevo’s access for @${username}. Until you reconnect it, Beevo can’t send private replies for this account.`, "Reconnecting takes about a minute and keeps your automations."],
      cta: { label: "Reconnect Instagram", path: "/dashboard/instagram" },
    });
  }

  subscriptionActivated(userId: string, subscriptionId: string, planName: string) {
    return this.toUser(userId, `sub_active:${subscriptionId}`, "subscription_activated", {
      subject: `Your Beevo ${planName} plan is active`,
      lines: [`Your payment was confirmed and your ${planName} plan is now active.`, "Next, connect your Instagram professional account and publish your first automation."],
      cta: { label: "Open dashboard", path: "/dashboard" },
    });
  }

  paymentSucceeded(userId: string, paymentId: string, amountPaise: number) {
    return this.toUser(userId, `pay_ok:${paymentId}`, "payment_succeeded", {
      subject: "Payment received — thank you",
      lines: [`We received your payment of ₹${(amountPaise / 100).toLocaleString("en-IN", { minimumFractionDigits: 2 })}. Your invoice is available in Billing.`],
      cta: { label: "View billing", path: "/dashboard/billing" },
    });
  }

  paymentFailed(userId: string, paymentId: string) {
    return this.toUser(userId, `pay_fail:${paymentId}`, "payment_failed", {
      subject: "Your Beevo payment didn’t go through",
      lines: ["Your latest payment failed, so your plan is on hold and automations can’t send replies.", "Update your payment method to resume service."],
      cta: { label: "Fix payment", path: "/dashboard/billing" },
    });
  }

  cancelScheduled(userId: string, subscriptionId: string, endsAt: Date | null) {
    return this.toUser(userId, `sub_cancel:${subscriptionId}:${endsAt?.toISOString() ?? "now"}`, "subscription_cancel_scheduled", {
      subject: "Your Beevo subscription is set to end",
      lines: [endsAt ? `Your plan stays active until ${endsAt.toLocaleDateString("en-IN", { day: "numeric", month: "long", year: "numeric", timeZone: "Asia/Kolkata" })}. It won’t renew after that.` : "Your plan has been cancelled.", "Changed your mind? You can resume from Billing before it ends."],
      cta: { label: "Manage billing", path: "/dashboard/billing" },
    });
  }

  subscriptionEnded(userId: string, subscriptionId: string, status: string) {
    return this.toUser(userId, `sub_end:${subscriptionId}:${status}`, "subscription_ended", {
      subject: "Your Beevo plan has ended",
      lines: ["Your subscription is no longer active, so your automations have stopped sending replies. Your data is kept so you can pick up where you left off."],
      cta: { label: "Choose a plan", path: "/dashboard/billing" },
    });
  }

  planChanged(userId: string, subscriptionId: string, planName: string, stamp: string) {
    return this.toUser(userId, `plan_changed:${subscriptionId}:${stamp}`, "plan_changed", {
      subject: `You’re now on Beevo ${planName}`,
      lines: [`Your plan was changed to ${planName}. New limits apply from now.`],
      cta: { label: "View billing", path: "/dashboard/billing" },
    });
  }

  replyAllowance(userId: string, periodStart: Date, kind: "low" | "reached", limit: number) {
    return this.toUser(userId, `allowance_${kind}:${userId}:${periodStart.toISOString()}`, kind === "low" ? "reply_allowance_low" : "reply_allowance_reached", {
      subject: kind === "low" ? "You’ve used 80% of this month’s replies" : "You’ve reached this month’s reply allowance",
      lines: [kind === "low" ? `You’ve used 80% of your ${limit.toLocaleString("en-IN")} successful replies for this billing month.` : `You’ve used all ${limit.toLocaleString("en-IN")} successful replies for this billing month. New matching comments won’t get a reply until your next billing month or a plan upgrade.`],
      cta: { label: "View usage", path: "/dashboard/billing" },
    });
  }

  supportReceived(to: string, userId: string | null, reference: string, subject: string) {
    return this.send({ dedupeKey: `support:${reference}`, template: "support_ticket_received", to, userId, message: { subject: `We received your request (${reference})`, lines: [`Thanks — we’ve received your request “${subject}”. Your reference is ${reference}. We’ll reply by email.`] } });
  }

  supportInternal(reference: string, from: string, category: string, subject: string, message: string, priority: boolean) {
    const inbox = this.config.resend?.supportInbox;
    if (!inbox) return Promise.resolve("skipped" as const);
    return this.send({ dedupeKey: `support_int:${reference}`, template: "support_ticket_internal", to: inbox, replyTo: from, message: { subject: `${priority ? "[PRIORITY] " : ""}[${reference}] ${category}: ${subject}`.slice(0, 200), lines: [`From: ${from}`, `Category: ${category}`, message] } });
  }

  contactReceived(to: string, reference: string) {
    return this.send({ dedupeKey: `contact:${reference}`, template: "contact_received", to, message: { subject: `We received your message (${reference})`, lines: [`Thanks for contacting Beevo. Your reference is ${reference}. We’ll reply by email.`] } });
  }

  contactInternal(reference: string, from: string, name: string, topic: string, message: string) {
    const inbox = this.config.resend?.supportInbox;
    if (!inbox) return Promise.resolve("skipped" as const);
    return this.send({ dedupeKey: `contact_int:${reference}`, template: "contact_internal", to: inbox, replyTo: from, message: { subject: `[${reference}] Contact (${topic}) from ${name}`.slice(0, 200), lines: [`From: ${name} <${from}>`, `Topic: ${topic}`, message] } });
  }

  exportReady(userId: string, exportId: string) {
    return this.toUser(userId, `export:${exportId}`, "data_export_ready", { subject: "Your Beevo data export is ready", lines: ["Your data export is ready to download. The link in your dashboard works for 7 days."], cta: { label: "Download export", path: "/dashboard/settings" } });
  }

  accountDeleted(email: string, userId: string) {
    return this.send({ dedupeKey: `deleted:${userId}`, template: "account_deleted", to: email, message: { subject: "Your Beevo account has been deleted", lines: ["Your Beevo account and its data have been deleted, and your subscription was cancelled. Payment records we must keep by law are retained without your profile.", "If you didn’t request this, reply to this email."] } });
  }

  testimonialActionNeeded(userId: string, testimonialId: string, version: number) {
    return this.toUser(userId, `testimonial:${testimonialId}:${version}`, "testimonial_action_needed", { subject: "Your Beevo feedback needs your input", lines: ["We’d like to feature your feedback. Please review it and confirm whether we may publish it."], cta: { label: "Review feedback", path: "/dashboard/settings/feedback" } });
  }
}
