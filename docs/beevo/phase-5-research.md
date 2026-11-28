# Phase 5 — Research and feasibility (before coding)

_Prepared 27 Nov 2026. Official documentation is primary evidence; vendor/blog sources are marked secondary and used only to cross-check._

## 0. Repository findings

| Item | Finding |
|---|---|
| Requested docs | `architecture.md`, `database-schema.md`, `api-contracts.md` and `security-model.md` **do not exist**. Phases 1–4 recorded contracts in `src/lib/api/*-contracts.ts` and the handoffs. Phase 5 will create these four documents as deliverables. |
| Frontend | Next.js 16.4.6, React 19.3, Tailwind 4.3.3, Supabase SSR already wired. Not a git repository yet. |
| shadcn/ui | **Not used.** Phases 1–4 built a custom component set (`src/components/dashboard/ui.tsx`, `ConfirmDialog`, `forms/fields.tsx`) that implements `design-system.md`. |
| API contracts | 33 customer endpoints (`dashboard-contracts.ts`) and 19 admin/testimonial endpoints (`admin-contracts.ts`). A dev-only contract server (`~/qa`) is the only implementation today. |
| **Meta login method** | **Phases 1–4 were designed for Instagram API with Instagram Login** (`instagram_business_basic`, `instagram_business_manage_comments`, `instagram_business_manage_messages`; no Facebook Page). The Phase 5 brief calls the baseline "Instagram API with Facebook Login". **This conflicts with the existing design and needs an owner decision (§2).** |
| Sandbox | 2 vCPU, ~2 GB RAM, Node 20.20 (Vercel/Supabase SDK want Node 22+ in production). A real PostgreSQL server runs locally via `embedded-postgres` and **RLS works**, so schema, migrations, RLS and concurrency tests can be real. There are **no** Supabase, Meta, Dodo, Resend, Vercel or GitHub credentials. |

## 1. Meta Instagram Platform (official, fetched today)

Sources: developers.facebook.com/documentation/instagram-platform — `private-replies.md`, `webhooks.md`, `webhooks/setup.md`, `webhooks/fields.md`, `webhooks/examples.md`.

- **Three setups exist now:**
  - **Unified Login** (Business Integration System User token, `graph.facebook.com`);
  - **Instagram Login** (Instagram User token, `graph.instagram.com`, Business Login for Instagram);
  - **Facebook Login** (Facebook Page token, `graph.facebook.com`, needs a linked Page).
  - Hosts, tokens and account IDs are **not interchangeable**. Do not mix setups.
- **Private reply:** `POST /<IG_ID>/messages` with `{"recipient":{"comment_id":"…"},"message":{"text":"…"}}`. On success the response is `{recipient_id, message_id}`.
  - One message per commenter/comment.
  - Must be sent within **7 days** of comment creation (Live: only during the broadcast).
  - Follow-ups are allowed only after the person responds, within 24 h.
  - The reply includes a link to the commented post.
- **Permissions for private replies:**

  | Setup | Permissions |
  |---|---|
  | Instagram Login | `instagram_business_basic`, `instagram_business_manage_comments` (messaging scope `instagram_business_manage_messages` is used for messaging and echo webhooks) |
  | Facebook Login | `instagram_basic`, `instagram_manage_comments`, `pages_read_engagement` (+ `pages_manage_metadata`, `pages_show_list` for webhooks) |
  | Unified Login | adds `instagram_manage_messages` |
- **Webhooks:**
  - The app must be **Live**.
  - **Advanced Access** is required for `comments`.
  - **Business verification** is required for production.
  - The media owner's account must be **public**.
  - Per-account subscription: `POST /<IG_ID>/subscribed_apps?subscribed_fields=comments` (Instagram Login).
- **Comment payload** (Instagram Login): `entry[].id` = the app user's IG account ID; `changes[].value` = `{id (comment), from {id, username}, text, media {id, media_product_type}}`. `media_product_type` describes where the media sits: **ad, feed, story or reel**.
- **Delivery semantics:**
  - Payloads are signed (`X-Hub-Signature-256`, HMAC-SHA256 of the **raw body** with the App Secret).
  - Respond with **200 OK promptly**; the docs give no numeric timeout.
  - Batches can hold up to **1,000 updates**.
  - Failed deliveries are **retried immediately, then with decreasing frequency for 36 h**, and dropped after that. There is no historical store, so deduplication is mandatory.
- **Reconciliation options** (Instagram Login):
  - the `message_echoes` webhook field (echoes of messages the business sends);
  - the Conversations API (`GET /{ig-user-id}/conversations?fields=messages{id,created_time,from,to,message}`).
  - These allow an **ambiguous** send to be checked against Meta instead of re-sent.
- **Rate limit:** secondary sources consistently cite **750 private-reply calls/hour per account** (posts/reels) and quote Meta's overview page. This must be confirmed against Meta's rate-limit page before it is relied on.
- **Reels:** the current official comments payload documents `reel` as a media location. The brief's statement that the comments webhook does not support Reels does **not** appear on the pages fetched today. Reels still require the **full independent proof** on a real account (§8 of the brief) and stay disabled until it passes.

## 2. Synchronous webhook feasibility (no background jobs)

Platform limits:
- **Vercel Functions** (Fluid compute, default): **300 s default/max on Hobby; 300 s default, 800 s max on Pro.** NestJS deploys zero-config as **one Vercel Function** (entry `src/main.ts`). `maxDuration` for zero-config NestJS is set in Project Settings, not `vercel.json`.
- **Meta:** respond "promptly". Secondary sources cite 5–20 s; the official pages give no number.

Expected cost of one comment, processed synchronously:
1. verify signature;
2. look up the account;
3. insert the event (dedupe on comment ID);
4. match automations;
5. reserve usage (one short transaction);
6. one Graph API call (typically ~0.3–2 s);
7. one short transaction to record the result.

Expected total is about **0.5–3 s**, well inside Vercel's limit and very likely inside Meta's window. **For normal traffic, synchronous processing is technically compatible.** This must be **measured on the deployed Vercel URL** with a real Meta webhook before launch; local timings prove nothing.

**Where synchronous-only breaks down — owner approval needed:**

| Risk | Why | Options without a queue |
|---|---|---|
| **Large batches** (up to 1,000 comments in one POST during a viral spike) | 1,000 sequential Graph calls can exceed Meta's acknowledgement window and possibly 300 s | (a) process within a time budget, record unprocessed comments as `RECEIVED`, and return 200; those comments are not replied to unless retried manually. (b) Process within a time budget, then return a non-200 so Meta redelivers the batch; deduplication skips finished items. **This risks Meta marking the endpoint unhealthy.** |
| **Rate limit** (~750/h per account) and transient Meta errors (5xx, throttling codes 4/17/32/613) | Without a scheduler, nothing can retry later | Record `FAILED` with the reason. Add a **customer- or admin-initiated "Retry eligible failed replies" button**: a synchronous request, processed in a bounded batch, only within the 7-day window, never for `AMBIGUOUS`. **This is not a background job.** |
| **Token lifetime** (Instagram Login long-lived tokens ≈ 60 days, refreshable) | No cron to refresh tokens | Refresh **opportunistically** whenever a webhook, dashboard visit or API call touches an account whose token is more than 24 h old and within the refresh window. Idle accounts can expire. The customer is told and emailed **at the moment it is detected**. |
| **Retention/purge** | No scheduled deletion | Purge on access plus an **admin-triggered retention purge** endpoint (audited). |
| **Ambiguous sends** | Network timeout after the request left: unknown whether Meta delivered | Never auto-retry. Mark `AMBIGUOUS`, then reconcile through `message_echoes`/Conversations API (when an echo arrives, or when a user or admin clicks "Check with Meta"). The reply counts as sent only when confirmed. |

## 3. Supabase Auth

- Use `@supabase/ssr` cookie sessions in Next.js. The NestJS API **verifies the access token independently** against the project **JWKS** (`/auth/v1/.well-known/jwks.json`, asymmetric ES256/RSA keys; the default for projects created after 1 May 2025), checking `iss`, `aud=authenticated`, `exp` and `sub`.
- Use `getUser()` (a round trip to Auth) before high-risk actions: account deletion, billing, admin operations.
- Keys: **publishable** (`sb_publishable_…`, browser) and **secret** (`sb_secret_…`, server only, bypasses RLS). Legacy anon/service_role keys are being retired by the end of 2026.
- Roles live in a **database table** (`role_assignments`), never in `user_metadata`.

## 4. Prisma + Supabase + Vercel

- **Prisma 7 requires a driver adapter:** `@prisma/adapter-pg` with `pg`.
- Runtime uses Supavisor **transaction pooler** (port 6543, `?pgbouncer=true`), with `max` kept small per instance (Fluid compute reuses instances).
- Migrations use `DIRECT_URL` (direct 5432 or session pooler), configured in `prisma.config.ts`.
- Never hold a transaction open across a Meta/Dodo/Resend call.
- **RLS with Prisma:** the API connects as a dedicated non-superuser role. Per request, it runs queries inside a transaction that sets `request.jwt.claims` and `SET LOCAL ROLE authenticated`, so Postgres policies (`auth.uid()`) enforce isolation **in addition to** service-level ownership checks. Webhook and admin paths use a separate, explicitly scoped privileged role.

## 5. Dodo Payments

- **Merchant Acceptance Policy:** "Marketing & outreach tools" **require review** ("No spam, scraping, or fake engagement"). "Spam, mass outreach or scraping tools" and "engagement manipulation" are **prohibited**. Beevo must submit its real use case (official-API, one reply to a person who commented) and obtain approval **before live payments**.
- Webhooks use Standard Webhooks headers: `webhook-id`, `webhook-timestamp`, `webhook-signature`.
- Events: payment succeeded/failed/processing/cancelled; subscription active/renewed/on_hold/plan_changed/cancelled/failed/expired; dispute opened/…/won/lost. Up to 8 retries, possibly out of order.
- Checkout success URLs are **not** payment proof.

## 6. Indian data protection (DPDP Act 2023 + DPDP Rules 2025)

- The rules were notified **13 Nov 2025** (G.S.R. 846(E)) and phase in:

  | Phase | Date | What starts |
  |---|---|---|
  | Phase 2 | 13 Nov 2026 | Consent Managers |
  | **Phase 3** | **13 May 2027** | Core duties: notice (Rule 3), security safeguards (Rule 6), **breach intimation without delay plus a detailed report to the Data Protection Board within 72 h** (Rule 7), retention/erasure (Rule 8), grievance officer (Rule 9), Data Principal rights (Rule 14), cross-border transfers (Rule 15) |
- Design now for Phase 3:
  - itemised notice at collection;
  - consent withdrawal as easy as giving consent;
  - access/correction/erasure requests;
  - erasure when the purpose ends;
  - logs kept **at least 1 year**;
  - a breach runbook (also covering CERT-In's 6-hour incident reporting);
  - processor contracts with Supabase, Vercel, Resend, Dodo and Meta.
- Penalties reach up to ₹250 crore. These are secondary summaries of the gazette, so legal review is required.

## 7. What can and cannot be proven from this sandbox

| Can be done here (real) | Needs owner accounts/credentials (cannot be faked) |
|---|---|
| NestJS API, all modules, DTO validation, guards, error model, correlation IDs | Supabase project (Auth, Storage, pooled Postgres), with dev/staging/prod separation |
| Prisma schema, migrations, **RLS policies and cross-tenant tests on a real Postgres** | Meta app (Live, Advanced Access, business verification), a test IG professional account, **Posts proof**, **Reels proof** |
| Webhook signature verification, dedupe, reply state machine, usage reservation **under real concurrent DB load** | Dodo test-mode keys, merchant review submission, real webhook lifecycle |
| Meta/Dodo/Resend clients against official request/response contracts (contract tests with recorded official shapes) | Resend verified domain |
| Connecting every frontend route to the real API locally | Vercel deployment, Function timing, concurrent load tests on the deployed URL, GitHub repository |

Nothing in the second column will be marked done until it is run on the real service.

## 8. Owner decisions (27 Nov 2026)

| # | Question | Decision |
|---|---|---|
| D1 | Meta login method | **Instagram API with Instagram Login** (`graph.instagram.com`, `instagram_business_basic`, `instagram_business_manage_comments`, `instagram_business_manage_messages`). Facebook Login and Unified Login are not used and not mixed. |
| D2 | No background jobs | **Approved, all safeguards:** rate-limited/transient failures → `FAILED` plus a user/admin "Retry eligible failed replies" request (synchronous, bounded, 7-day window, never `AMBIGUOUS`); opportunistic token refresh on use; admin-triggered retention purge; `AMBIGUOUS` only reconciled against Meta (echo/Conversations), never re-sent; oversized batches processed within a time budget, remainder left `RECEIVED` for manual retry, and Meta always gets 200 once the signature is valid. |
| D3 | Credentials | **Build and test everything locally now.** Posts proof, Reels proof, Dodo lifecycle, Resend domain, Supabase project and Vercel deployment are marked **pending** until test credentials are supplied. |
| D4 | shadcn/ui | **Incremental:** shadcn is set up with Beevo tokens and used for accessible primitives only. No visual changes. |
| D5 | Refund events | **Ignored.** Beevo handles no refund events at all. Only disputes/chargebacks are tracked. Payment records stay unchanged if Dodo issues a refund outside Beevo; this limitation is documented. |
