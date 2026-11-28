import { Controller, HttpCode, Post, Req, SetMetadata } from "@nestjs/common";
import { Webhook } from "standardwebhooks";
import { Public, type AuthedRequest } from "../../common/auth.js";
import { Db } from "../../common/db.js";
import { ApiError } from "../../common/errors.js";
import { RAW_RESPONSE } from "../../common/http.js";
import { sha256Hex } from "../../common/crypto.js";
import { log } from "../../common/logger.js";
import { BillingService, type ApplyResult } from "./billing.service.js";
import { DodoClient, type DodoDispute, type DodoPayment, type DodoSubscription } from "./dodo-client.js";

interface DodoEvent { business_id: string; type: string; timestamp: string; data: unknown }

/**
 * Dodo webhooks (Standard Webhooks). Verified on the raw body (5-minute timestamp tolerance, enforced by the
 * library), de-duplicated by `webhook-id`, applied synchronously and out-of-order safe.
 * Refund events are acknowledged and ignored (owner decision D5).
 * Non-2xx is returned only for transient failures so Dodo redelivers (provider retry, not a Beevo queue).
 */
@Controller({ path: "webhooks/dodo", version: "1" })
export class DodoWebhooksController {
  constructor(
    private readonly db: Db,
    private readonly dodo: DodoClient,
    private readonly billing: BillingService,
  ) {}

  @Public()
  @Post()
  @HttpCode(200)
  @SetMetadata(RAW_RESPONSE, true)
  async receive(@Req() req: AuthedRequest) {
    const secret = this.dodo.dodo.webhookSecret;
    const raw = req.rawBody;
    const id = req.headers["webhook-id"];
    const headers = { "webhook-id": String(id ?? ""), "webhook-timestamp": String(req.headers["webhook-timestamp"] ?? ""), "webhook-signature": String(req.headers["webhook-signature"] ?? "") };
    let event: DodoEvent;
    try {
      if (!raw || typeof id !== "string") throw new Error("missing");
      event = new Webhook(secret).verify(raw.toString("utf8"), headers) as DodoEvent;
    } catch {
      log.warn("dodo_webhook.signature_invalid", { hasBody: Boolean(raw), hasId: typeof id === "string" });
      throw new ApiError(401, "signature_invalid", "Invalid signature.");
    }
    const webhookId = id as string;

    const inserted = await this.db.system.$queryRaw<{ result: string; inserted: boolean }[]>`
      insert into app.dodo_webhook_events (webhook_id, event_type, body_sha256)
      values (${webhookId}, ${event.type.slice(0, 80)}, ${sha256Hex(raw!)})
      on conflict (webhook_id) do update set event_type = excluded.event_type
      returning result, (xmax = 0) as inserted`;
    const prior = inserted[0];
    if (!prior.inserted && prior.result !== "received" && prior.result !== "failed") return { received: true, duplicate: true };

    const at = new Date(event.timestamp);
    const eventAt = Number.isNaN(at.getTime()) ? new Date() : at;
    let result: ApplyResult = "ignored";
    try {
      if (event.type.startsWith("subscription.")) result = await this.billing.applySubscription(event.data as DodoSubscription, eventAt);
      else if (event.type.startsWith("payment.")) result = await this.billing.applyPayment(event.data as DodoPayment, eventAt);
      else if (event.type.startsWith("dispute.")) result = await this.billing.applyDispute(event.data as DodoDispute, eventAt);
      // refund.* (D5) and every other event type: acknowledged, ignored.
    } catch (e) {
      await this.db.system.dodoWebhookEvent.update({ where: { webhookId }, data: { result: "failed", errorCode: e instanceof ApiError ? e.code : "internal", processedAt: new Date() } });
      log.error("dodo_webhook.failed", { type: event.type, error: e instanceof Error ? e : String(e) });
      throw e instanceof ApiError && e.status === 503 ? e : new ApiError(500, "internal", "Webhook processing failed.");
    }
    await this.db.system.dodoWebhookEvent.update({ where: { webhookId }, data: { result, processedAt: new Date() } });
    return { received: true, result };
  }
}
