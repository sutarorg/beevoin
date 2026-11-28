# Beevo billing (Dodo Payments)

Status: implemented and tested locally against recorded Dodo SDK shapes (`dodopayments@2.63.1`). **Live payments are not enabled.** They need Dodo merchant review, live products and a live webhook secret (see "Release blockers").

Code: `backend/src/modules/billing/` (`dodo-client.ts`, `billing.service.ts`, `billing.controller.ts`, `dodo-webhooks.controller.ts`).
Tests: `backend/test/integration/billing.test.ts` (15 tests).

## Plans

There is one server-side config, `backend/src/shared/plans.ts`. A parity test fails the build if it drifts from `src/content/pricing.ts`.

| Plan | Monthly | Annual | Accounts | Active automations | Confirmed replies / billing month | Extras |
|---|---:|---:|---:|---:|---:|---|
| Starter | ₹299 | ₹2,990 | 1 | 5 | 1,000 | — |
| Growth | ₹699 | ₹6,990 | 2 | 20 | 5,000 | Data export |
| Pro | ₹1,499 | ₹14,990 | 5 | 50 | 20,000 | Data export, priority support |

- There is no free plan and no trial.
- Each of the six plan/interval pairs maps to one Dodo product (`DODO_PRODUCT_{STARTER,GROWTH,PRO}_{MONTHLY,ANNUAL}`). Events for any other product are acknowledged and ignored (tested).

## Checkout

1. `POST /v1/billing/checkout {plan, interval}` requires a verified email. It refuses with `409 already_subscribed` when a live subscription exists, and is limited to 10 per 10 minutes.
2. The server creates a Dodo checkout session with metadata `{user_id, checkout_id}` and `return_url = ${WEB_APP_URL}/dashboard/billing?checkout=<id>`. The local session expires after 24 h.
3. **The return URL is not proof of payment.** The billing page polls `GET /v1/billing/checkouts/:id` (120 per 10 minutes). That endpoint fetches the session from Dodo server-side and applies the subscription only when `metadata.user_id` matches the caller.
4. The verified webhook remains the source of truth. Either path is idempotent.

## Webhooks (`POST /v1/webhooks/dodo`)

- **Signature:** Standard Webhooks (`webhook-id`, `webhook-timestamp`, `webhook-signature`) over the raw body. A bad signature, or a timestamp more than 5 minutes old, returns `401`.
- **Deduplication:** `webhook-id` is unique in `app.dodo_webhook_events`. Duplicates are acknowledged without re-applying.
- **Ordering:** each row stores the provider's `updated_at`, and older events are ignored as `stale`.
- **Processing:** synchronous, in the request. There is no queue.
  - A dispute that arrives before its payment returns `503`, so Dodo retries it (up to 8 retries).
  - Any other failure returns `500` and is recorded with an error code.
- **Second live subscription:** a uniqueness constraint (one live subscription per user) rejects it. It is audited as `billing.second_live_subscription` (result `failure`), is never merged, and the first subscription stays authoritative (tested). An admin resolves it in Dodo.

### Status mapping

| Dodo `subscription.status` | Beevo status | Entitled? | Notes |
|---|---|---|---|
| `pending` | `pending` | no | |
| `active` | `active` | yes | |
| `past_due` | `active` | yes | `lastPaymentStatus = failed`; the dashboard shows a payment warning |
| `on_hold` | `on_hold` | **no** | renewal failed; replies stop |
| `paused` | `on_hold` | no | |
| `cancelled` | `cancelled` | no | |
| `failed` | `failed` | no | |
| `expired` | `expired` | no | |

Only `active` grants entitlements (`isEntitled`). Payments map to `succeeded`, `failed`, `processing` or `cancelled`. All of Dodo's `requires_*` and `partially_*` intent states map to `processing`.

### Disputes and chargebacks

`dispute.*` events are stored in `app.disputes` with Dodo's status (`opened`, `challenged`, `accepted`, `cancelled`, `expired`, `won`, `lost`). They appear in the admin payments list, which has an `open`/`any`/`none` filter, and on the overview.

### Refunds (owner decision D5)

**Beevo does not issue refunds, and `refund.*` webhooks are acknowledged and ignored.** No refund state exists anywhere in the product, and `/refund-policy` 308-redirects to `/cancellation-policy`.

Known limitation: if a refund is issued from the Dodo dashboard, Beevo will not show it. The payment stays `succeeded` locally. Any refund made outside Beevo must be reconciled manually in Dodo.

## Plan changes, cancellation, payment method

- **Upgrade:** `POST /subscriptions/{id}/change-plan` with `proration_billing_mode = difference_immediately` and `effective_at = immediately`. The new limits apply when Dodo confirms the change.
- **Downgrade:** `do_not_bill`, `effective_at = next_billing_date`.
  - The change is shown as `scheduledChange` until it takes effect.
  - After a downgrade, only the oldest N connected Instagram accounts keep sending, where N is the plan allowance.
- **Same plan and interval:** `409 plan_unchanged`.
- **Cancel / undo cancel:** `PATCH /subscriptions/{id}` with `cancel_at_next_billing_date`.
  - Access continues until the period ends.
  - There is no partial refund (see D5).
- **Account deletion:** cancels the subscription immediately in Dodo (`status: cancelled`) before the account data is deleted.
- **Payment method:** `POST /subscriptions/{id}/update-payment-method` returns a Dodo-hosted link. Beevo never sees card data.

## Invoices and receipts

- **Invoice:** `GET /v1/billing/payments/:id/invoice` fetches the invoice URL live from Dodo (`GET /payments/{id}`).
- **Receipts:** separate receipts are **not available**. The receipt route returns `404`, and the UI offers the invoice only.
- **Amounts:** stored in paise exactly as Dodo reports them, including tax when Dodo provides it.

## Usage metering

- Only **confirmed** (`SENT`) private replies count, per actual billing period. Periods are anchored on the subscription start and clamped to month ends.
- Concurrent sends reserve usage atomically in SQL (`confirmed + reserved < limit`).
- A definite failure releases its reservation. An `AMBIGUOUS` send keeps the reservation until an admin reconciles it with Instagram.

## Admin

- `POST /v1/admin/customers/:id/operations {operation: {type: "sync_subscription"}, reason, requestKey}` re-reads the subscription from Dodo and applies it. The operation is audited, and each `requestKey` is applied only once.
- The admin subscriptions and payments lists show masked provider references only.

## Rate limits

| Bucket | Limit |
|---|---|
| `checkout` | 10 per 10 minutes |
| `billing_write` (change, cancel, payment method) | 10 per 10 minutes |
| `billing_refresh` | 10 per 10 minutes |
| `checkout_poll` | 120 per 10 minutes |

## Release blockers

| Item | Status |
|---|---|
| Dodo merchant review approved | pending |
| Live products created; the six `DODO_PRODUCT_*` set in prod | pending |
| Live webhook endpoint registered and secret set (`DODO_WEBHOOK_SECRET`) | pending |
| End-to-end test-mode purchase on the deployed staging environment | pending (D3: needs test credentials) |
