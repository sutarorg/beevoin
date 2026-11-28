# Phase 5 — Technical implementation plan

Inputs: `phase-5-research.md` (research and owner decisions D1–D5), `src/lib/api/dashboard-contracts.ts` and `admin-contracts.ts` (the API contracts the frontend already calls), and the Phase 1–4 handoffs.

## 1. Repository layout

```
beevo/                      Next.js app (unchanged location; Vercel project "beevo-web")
  backend/                  NestJS API (own package; Vercel project "beevo-api", Root Directory = backend)
    prisma/schema.prisma    data model (schema "app", not exposed through the Supabase Data API)
    prisma/migrations/      SQL migrations (Prisma DDL + hand-written RLS/grants/functions)
    prisma.config.ts        DIRECT_URL for migrations
    src/main.ts             entry; Vercel zero-config detects it
    src/common/             config, errors, correlation, auth guard, db (RLS-scoped tx), crypto, rate limit
    src/shared/             pure domain rules shared with the frontend (keywords, reply text, plans) + parity tests
    src/modules/<name>/     one Nest module per domain (list in §3)
    test/                   unit + integration (real PostgreSQL) + e2e
    supabase/               Storage bucket/policy SQL, auth email template notes
  docs/beevo/               architecture.md, database-schema.md, api-contracts.md, security-model.md, handoff
```

## 2. Runtime architecture

- **Browser → Next.js** (Server Components and Server Actions). Supabase SSR cookies hold the session; the browser never talks to the API with secrets.
- **Next.js server → NestJS** (`BEEVO_API_URL`) with `Authorization: Bearer <Supabase access token>` and `X-Correlation-Id`.
- **NestJS** verifies the JWT against the Supabase JWKS (`jose`: issuer, audience `authenticated`, expiry, ES256/RS256). It loads role and status from `app.profiles`/`app.role_assignments`, and calls Supabase `auth/v1/user` before high-risk actions.
- **Database:**
  - Prisma 7 with `@prisma/adapter-pg` through the Supavisor transaction pooler (`max` 2 per Fluid instance).
  - Customer requests run inside a short transaction that sets `role authenticated` and `request.jwt.claims`, so **PostgreSQL RLS enforces tenant isolation** in addition to the explicit `userId` filters.
  - System paths (webhooks, admin) use the owner connection with explicit scoping, and every admin access is audited.
- **External calls** (Meta, Dodo, Resend, Supabase Admin/Storage) are always made **outside** database transactions, with timeouts.
- **No queues, workers, cron or deferred processing** (owner decision D2). Every operation completes inside its HTTP request.

## 3. NestJS modules

`health`, `auth`, `users`, `plans`, `subscriptions`, `billing`, `payments`, `instagram`, `meta-oauth`, `meta-webhooks`, `automations`, `automation-validation`, `private-replies`, `usage`, `storage`, `notifications` (Resend), `contact`, `support`, `admin`, `testimonials`, `audit-logs`, `exports` (inside `users`).

**Cross-cutting rules:**
- URI versioning `/v1`.
- Global validation pipe (whitelist, forbid unknown fields).
- Typed `{data}` envelopes and the error envelope `{message, code, fieldErrors?, details:{correlationId}}`.
- Correlation-ID middleware.
- Structured JSON logs with secret redaction.
- Helmet, CORS allow-list, body-size limits.
- Raw-body capture only on webhook routes.
- DB-backed fixed-window rate limits (no Redis).
- No `any`: `strict`, `noImplicitAny` and the ESLint `no-explicit-any` rule.

## 4. Data model (schema `app`)

| Area | Tables |
|---|---|
| Identity | `profiles`, `role_assignments`, `consents` |
| Plans | config in code (`shared/plans.ts`, identical to `src/content/pricing.ts`), plus a plan snapshot on each subscription |
| Billing | `billing_customers`, `subscriptions`, `checkout_sessions`, `payments`, `disputes`, `dodo_webhook_events` |
| Instagram | `instagram_accounts` (tokens AES-256-GCM encrypted), `oauth_states`, `instagram_media` (cache) |
| Automations | `automations`, `automation_keywords` (normalised, unique per active account+media), `automation_requests` (idempotency) |
| Delivery | `meta_webhook_events` (raw body hash, dedupe), `comment_events` (unique `(account, comment_id)`), `reply_attempts` (state machine) |
| Usage | `usage_periods` (`user_id`, `period_start`, `limit_snapshot`, `reserved`, `confirmed`; conditional atomic updates) |
| Support | `support_tickets`, `contact_messages` |
| Content | `testimonials`, `testimonial_evidence`, `testimonial_events` |
| Ops | `audit_logs` (append-only via trigger), `idempotency_keys`, `rate_limits`, `data_exports`, `deletion_requests`, `integration_records`, `email_log` |

## 5. Reply pipeline (synchronous)

1. `POST /v1/webhooks/meta`: read the raw body, check `X-Hub-Signature-256` with a constant-time compare (401 on failure, nothing stored), then parse.
2. Insert a `meta_webhook_events` row (dedupe by body hash). For each change (budget: N changes / T seconds):
   1. Ignore anything that is not a `comments` field, or a comment by the account itself (`IGNORED`).
   2. Insert a `comment_events` row with the unique comment ID. A duplicate stops here.
   3. Find the active automation for `(account, media)` and match deterministically: `NOT_MATCHED` or a match.
   4. Check entitlement (subscription active, account within allowance, permissions, 7-day window, Reels capability). Failure gives `INELIGIBLE` with a reason.
   5. Short transaction: atomically reserve one reply in `usage_periods` and create a `reply_attempts` row in `RESERVED`. Allowance reached gives `INELIGIBLE`/`reply_allowance_reached`.
   6. Set `SENDING`, then call `POST graph.instagram.com/v27.0/<IG_ID>/messages` (8 s timeout, **no transaction open**).
   7. Short transaction:
      - 2xx with `message_id` gives `SENT` and confirms usage.
      - A definite Meta error gives `FAILED` (classified), releases the reservation, and sends a notification if the token expired.
      - A timeout, network error after send or 5xx gives `AMBIGUOUS`; the reservation is held, and the reply is **never retried automatically**.
3. Return 200 to Meta after any signed delivery, even for partial processing. Unprocessed items stay `RECEIVED` for a manual retry.
4. **Reconciliation:** customers and admins can trigger "Check with Meta" (Conversations API, or `message_echoes` webhook events) to resolve `AMBIGUOUS` to `SENT` (confirm usage) or `FAILED` (release). They can also trigger "Retry eligible failed replies", bounded, for transient failures only and within 7 days.

## 6. Billing (Dodo)

- **Checkout:** a server-created Dodo checkout session with `metadata.user_id` and `metadata.checkout_id`.
- **Activation:** happens only through a verified webhook or a server-side fetch of the subscription. The success URL only polls `GET /v1/billing/checkouts/{id}`.
- **Webhooks:**
  - Verified with Standard Webhooks (`webhook-id`/`-timestamp`/`-signature`, 5-minute tolerance) and deduplicated by `webhook-id`.
  - Out-of-order safe: events are applied only if newer than `provider_updated_at`. Processed synchronously.
- **Event handling:** subscription and payment lifecycle events, plus dispute events. Refund events are acknowledged and ignored (D5).
- **Plan change, cancel, resume and payment-method update** go through the Dodo API, and the local state is updated from the response or webhook.

## 7. Delivery order (this phase)

1. Scaffold, config validation, errors, correlation, health.
2. Prisma schema, migrations, RLS, grants, and the local Supabase shim for tests. Tenant-isolation tests.
3. Auth guard (JWKS), users/me, roles, admin guard, audit.
4. Instagram OAuth (state/CSRF/expiry/replay), token encryption, accounts, media.
5. Automations, validation and conflicts (shared keyword algorithm, parity test).
6. Webhooks, the reply state machine, usage. Concurrency, duplicate and timeout tests.
7. Billing (Dodo), payments, disputes.
8. Notifications (Resend), support, contact, exports, deletion, retention.
9. Admin, testimonials, storage.
10. Frontend wiring (remove contract-server dependence; auth pages connected to Supabase), shadcn primitives (D4).
11. Full test pass, screenshots, docs, handoff. Live proofs stay pending until credentials arrive (D3).
