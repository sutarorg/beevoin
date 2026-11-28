# Beevo — Phase 2 handoff (customer dashboard)

Phase 2 adds the authenticated customer dashboard to the existing Next.js app (`~/beevo`). It uses the same "Lumen Hive" brand system as the public site. Every screen reads from and writes to the documented Beevo API. The app contains **no mock data and no simulated success**. If the backend isn't reachable, each page shows an honest "service unavailable" state.

Phase 5 (backend) must implement the contracts below exactly. Ownership and entitlements **must** be enforced server-side, because the frontend checks are only for UX.

---

## 1. Environment

| Variable | Where | Purpose |
|---|---|---|
| `NEXT_PUBLIC_SUPABASE_URL` | public | Supabase project URL |
| `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` (or legacy `…_ANON_KEY`) | public | `sb_publishable_…` key. **Never** use the service-role key in this app. |
| `BEEVO_API_URL` | server only | Beevo API base URL. When unset, every call returns `not_configured` and the UI says the service isn't connected yet. |
| `NEXT_PUBLIC_SITE_URL` | public | Canonical origin, used for Supabase email redirects |
| `BEEVO_QA_AUTH` | dev only | `1` enables the QA session bypass. It only works under `next dev` (`NODE_ENV=development`), so it can never be enabled in a production build. |

If the Supabase variables are missing, sign-in shows "Authentication not configured" and every `/dashboard` route redirects to `/login`.

**Supabase email templates** (launch blocker) must link to
`{{ .SiteURL }}/auth/confirm?token_hash={{ .TokenHash }}&type=<signup|recovery|email_change|magiclink>&next={{ .RedirectTo }}`.
Add `${NEXT_PUBLIC_SITE_URL}/auth/confirm` to the allowed redirect URLs.

---

## 2. Auth and session

- `src/proxy.ts` refreshes the Supabase session cookie on every request (`getClaims()`). It redirects unauthenticated `/dashboard/**` requests to `/login?next=<path>&reason=signin`. Signed-in users who open `/login` or `/signup` are sent to `/dashboard`.
- `src/lib/auth/session.ts`: `requireSession(next)` runs in the dashboard layout and pages and returns `{ userId, email, accessToken }`. The access token is forwarded to the API as `Authorization: Bearer <token>`.
- `src/lib/auth/redirect.ts`: `safeNext()` accepts only same-origin relative paths (no `//`, no `\`, no scheme), so the intended destination is preserved without creating an open redirect.
- `/auth/confirm`: `verifyOtp({ token_hash, type })` or `exchangeCodeForSession(code)`, then redirects to the safe `next`.
- **Sign-up** stores `full_name`, `terms_accepted_at`, `plan_intent` and `interval_intent` in user metadata. After email confirmation the user lands on `/dashboard/billing?plan=&interval=`, and the chosen plan is preselected for checkout.
- **Password change** uses `supabase.auth.updateUser({ password, nonce? })`. If Supabase returns `reauthentication_needed`, the form asks for the emailed code (`reauthenticate()`).
- **"Sign out everywhere"** uses `signOut({ scope: "global" })`.

---

## 3. Routes

| Route | Contents | Main data |
|---|---|---|
| `/dashboard` | Greeting (profile name); health badges; alerts with actions; choose-plan card when there's no plan; 3 metrics: accounts / active automations / **successful** private replies vs allowance, plus remaining and billing month; automations summary; recent activity; plan panel (xl+) | `GET /v1/dashboard/overview`, `GET /v1/me` |
| `/dashboard/automations` | Search (`q`), status filter, sort, pagination, all in the URL. Table at lg+, cards below. Row actions: view / edit / pause / resume / delete (confirm) | `GET /v1/automations` |
| `/dashboard/automations/create` | **Phase 3 seven-step builder** (see `phase-3-handoff.md`). `/dashboard/automations/new` redirects here | accounts, media, `POST /v1/automations/validate`, `POST /v1/automations` |
| `/dashboard/automations/[id]` | All fields, exact reply text and links, issues with fix actions, delivery history (outcome filter and pager), pause / resume / edit / delete | `GET /v1/automations/:id`, `…/deliveries` |
| `/dashboard/automations/[id]?edit=1[&step=…]` | The same builder in edit mode; sends `version`. `/dashboard/automations/[id]/edit` redirects here | `PUT /v1/automations/:id` |
| `/dashboard/instagram` | Account cards (avatar, username, type / eligibility, connection and permission status, connected date, last sync, Reels capability), usage vs limit with an upgrade link, Connect / Reconnect / Refresh details / Refresh posts / Disconnect (confirm lists the affected automations). Handles the OAuth return. | `/v1/instagram/*` |
| `/dashboard/billing` | Subscription (plan, interval, status, period, provider-confirmed renewal date, payment status, scheduled change, cancellation state), refresh, cancel / resume, payment-method update when `on_hold`, usage, plans (`#plans`) with interval switch, checkout or plan change, payment history with invoice / receipt links | `/v1/billing/*`, `/v1/usage` |
| `/dashboard/billing/documents/[id]?kind=invoice\|receipt` | Route handler that asks the API for a document URL and redirects only to `https:` URLs | `GET /v1/billing/payments/:id/:kind` |
| `/dashboard/settings` | General: links to profile and security; **data export** (Growth / Pro; locked message and upgrade path on Starter); **support form** (shows a Priority badge only when `entitlements.prioritySupport`) | `/v1/exports`, `/v1/support/tickets` |
| `/dashboard/exports/[id]/download` | Streams the backend file (`no-store`, safe filename); on failure redirects to `/dashboard/settings?export=expired\|unavailable` | `GET /v1/exports/:id/download` |
| `/dashboard/settings/profile` | Name (PATCH), email, verification state with resend, log out | `PATCH /v1/me`, Supabase |
| `/dashboard/settings/security` | Change password (Supabase), sign out everywhere, account deletion request (type email to confirm) | Supabase, `POST /v1/account/deletion` |

Each route has a `loading.tsx` skeleton and is covered by the dashboard `error.tsx` boundary. `[id]` has `not-found.tsx`. All dashboard pages are `noindex`.

### Return URLs the backend must use
- **Instagram OAuth callback**: the backend handles Meta's callback, then redirects to
  `/dashboard/instagram?connect=success&account=<accountId>`, `?connect=cancelled`, or `?connect=error&reason=<permissions_declined|not_professional_account|account_limit_reached|account_already_connected|state_mismatch>`.
  The page claims success only if `GET /v1/instagram/accounts` lists that account as `connected`.
- **Dodo checkout**: set `return_url` to `/dashboard/billing?checkout=<checkoutId>`. The page shows "Confirming payment…" and polls `GET /v1/billing/checkouts/:id` (every 3 s, up to 20 tries, then "Check again"). **Success appears only when the backend reports `succeeded` from a verified Dodo webhook.** The redirect itself proves nothing.

---

## 4. API contract

The source of truth is `src/lib/api/dashboard-contracts.ts` (endpoints and types) and `src/lib/api/dashboard.ts` (typed services). All calls are server-side.

- **Success:** `{ "data": … }`. `204` means `null`.
- **Error:** `{ "message": string, "code"?: string, "fieldErrors"?: Record<string,string>, "details"?: object }`.
- **HTTP mapping:** 400 / 422 → `validation` (field errors are shown inline and user input is kept); 401 → `unauthorized` (redirect to login); 402 → `payment_required`; 403 → `forbidden`; 404 → `not_found`; 409 → `conflict`; 429 → `rate_limited`; 5xx or network → `unavailable`.
- **Domain `code`s the UI maps to specific actions:** `version_conflict`, `account_disconnected`, `permission_expired`, `permission_missing`, `media_unavailable`, `media_unsupported`, `reels_not_supported`, `subscription_inactive`, `automation_limit_reached`, `account_limit_reached`, `reply_allowance_reached`, `not_professional_account`, `account_already_connected`, `export_not_eligible`, `export_in_progress`, `export_expired`, `payment_failed`, `same_plan`, `no_subscription`, `invalid_confirmation` (see `src/lib/dashboard/errors.ts`).

| Method & path | Body / query | Returns |
|---|---|---|
| `GET /v1/me` | — | `Me { profile, subscription \| null, usage \| null, accountHealth }` |
| `PATCH /v1/me` | `{ name }` | `Profile` |
| `GET /v1/dashboard/overview` | — | `Overview { subscription, usage, accounts, automations{active,paused,draft,withIssues,recent[]}, recentActivity[], alerts[] }` |
| `GET /v1/usage` | — | `Usage \| null` (null without a live plan) |
| `GET /v1/instagram/accounts` | — | `InstagramAccount[]` (incl. `capabilities.reels`, `automations{total,active,items}`) |
| `POST /v1/instagram/oauth/start` | `{ reconnectAccountId? }` | `{ authorizationUrl }`. Must be an official `instagram.com` / `facebook.com` https URL; anything else is refused. |
| `POST /v1/instagram/accounts/:id/refresh` | — | `InstagramAccount` |
| `GET /v1/instagram/accounts/:id/media` | `?cursor` | `MediaPage { items: InstagramMedia[], nextCursor }` |
| `POST /v1/instagram/accounts/:id/media/refresh` | — | `{ count, syncedAt }` |
| `DELETE /v1/instagram/accounts/:id` | — | `{ affectedAutomations: AutomationRef[] }` (their real post-disconnect states) |
| `GET /v1/automations` | `?q&status&sort(updated_desc\|created_desc\|name_asc)&page&pageSize` | `Paged<Automation>` |
| `POST /v1/automations` | `AutomationInput { name, accountId, mediaId, trigger, reply{text,links}, publish }` | `Automation` |
| `GET /v1/automations/:id` | — | `Automation` (404 if not owned) |
| `PUT /v1/automations/:id` | `AutomationUpdate` (+ `version`) | `Automation` / 409 `version_conflict` |
| `POST /v1/automations/:id/status` | `{ status: "active"\|"paused", version }` | `Automation` |
| `DELETE /v1/automations/:id` | — | 204 |
| `GET /v1/automations/:id/deliveries` | `?outcome(sent\|skipped\|not_sent)&page&pageSize` | `Paged<DeliveryEvent>` |
| `GET /v1/billing/plans` | — | `BillingPlan[]`. Must equal `src/content/pricing.ts`. |
| `GET /v1/billing/subscription` | — | `Subscription \| null` |
| `POST /v1/billing/subscription/refresh` | — | `Subscription \| null` (re-sync from Dodo) |
| `POST /v1/billing/subscription/change` | `{ plan, interval }` | `PlanChangeResult { subscription, effective: immediate\|period_end, checkoutUrl?, checkoutId? }` |
| `POST /v1/billing/subscription/cancel` | — | `Subscription` (`cancelAtPeriodEnd: true`) |
| `POST /v1/billing/subscription/resume` | — | `Subscription` |
| `POST /v1/billing/subscription/payment-method` | — | `{ url }` (Dodo-hosted page) |
| `POST /v1/billing/checkout` | `{ plan, interval }` | `{ checkoutId, checkoutUrl }`. Must be https on `dodopayments.com` or a subdomain. |
| `GET /v1/billing/checkouts/:id` | — | `CheckoutStatus { status: pending\|succeeded\|failed\|expired\|cancelled, subscription }` |
| `GET /v1/billing/payments` | `?page&pageSize` | `Paged<Payment>` (amounts in **paise**, exactly as charged; `taxAmount` only if the provider reports it) |
| `GET /v1/billing/payments/:id/invoice\|receipt` | — | `{ url }` (https) |
| `GET /v1/exports` · `POST /v1/exports` | — | `DataExport[]` · `DataExport` |
| `GET /v1/exports/:id` | — | `DataExport` (queued / processing / ready / failed / expired) |
| `GET /v1/exports/:id/download` | — | the file (stream) |
| `POST /v1/support/tickets` | `{ category, subject, message, instagramAccountId \| null }` | `{ reference, priority }` |
| `POST /v1/account/deletion` | `{ confirmEmail }` | `{ status: scheduled\|completed, scheduledFor }` |

---

## 5. Entitlements and rules (the backend is authoritative)

| Plan | ₹/month | ₹/year (charged annually) | Accounts | Active automations | Successful replies / month | Export | Priority support |
|---|---|---|---|---|---|---|---|
| Starter | 299 | 2,990 | 1 | 5 | 1,000 | – | – |
| Growth | 699 | 6,990 | 2 | 20 | 5,000 | ✓ | – |
| Pro | 1,499 | 14,990 | 5 | 50 | 20,000 | ✓ | ✓ |

- There is no free plan or trial. Automations run only while a subscription is `active`. `on_hold` (failed renewal) pauses delivery and nothing is deleted.
- **Only confirmed `sent` deliveries count** toward the reply allowance. Skipped and failed deliveries don't count. The allowance resets monthly from the subscription start date, on annual plans too. There are no overage charges.
- Only `active` automations count toward the automation limit. Drafts and paused automations don't.
- Accounts in `connected` or `needs_reconnect` count toward the account allowance. `disconnected` accounts don't.
- Upgrades apply immediately (possibly via a Dodo authorisation `checkoutUrl`). Downgrades apply at renewal (`scheduledChange`). **A downgrade never deletes data.** If the customer is over the new limit, the backend pauses the excess automations (newest first is suggested) and reports this through `issues`.
- Cancelling keeps access until `currentPeriodEnd`. `renewsAt` must be set only when Dodo has confirmed the next renewal.
- **Export (Growth / Pro):** profile, automations (with reply text and links), accounts (username and status only) and delivery history. It must **never** include access tokens, refresh tokens, API keys, secrets or webhook signatures. Make the file available for 7 days.
- **Priority support (Pro):** `SupportTicket.priority` is set from the real entitlement. The UI makes no response-time promises.
- **Reels:** the `capabilities.reels` flag is set by the backend only after official Meta verification. Until then, reel media is listed as ineligible with `reels_not_supported`.
- Delivery: one private reply per comment, within Meta's 7-day window. Keyword matching is case-insensitive whole-word/phrase matching (algorithm `beevo-keyword-v1`, superseded in Phase 3 — see `phase-3-handoff.md`). The account's own comments are skipped.

---

## 6. Phase 5 must build

1. Supabase JWT verification on every request (JWKS). Scope every query to `sub`, and return 404 (not 403) for records the customer doesn't own.
2. All endpoints in §4, with the error shape and `code`s listed there. Optimistic concurrency (`version`) on automations.
3. Meta OAuth (Instagram Login), token storage (encrypted, never returned), long-lived token refresh, permission checks, the webhook for comments, the private-reply sender (`POST /<IG_ID>/messages` with `recipient.comment_id`), delivery logging with outcome and reason, and allowance metering that counts only `sent`.
4. Dodo Payments: checkout sessions, verified webhooks as the only source of subscription state, plan change / cancel / resume / payment-method links, payments with invoice / receipt URLs.
5. An export job queue, and file storage with signed, expiring URLs streamed through `/v1/exports/:id/download`.
6. A support ticket store with a priority flag; account deletion (a scheduled job that revokes Meta tokens and cancels the subscription).
7. Overview aggregation and alerts (kinds in `AlertKind`).

---

## 7. QA (not shipped)

- `~/qa/contract-server/server.mjs` is a standalone Node server on `127.0.0.1:4010`. It implements this contract with records labelled "QA …". It lives outside the repo and is never imported by the app.
  Scenarios: `new` (no plan, unverified email), `fresh` (Starter, nothing connected), `active` (Growth, 2 accounts, 7 automations, export ready), `issues` (on_hold, expired permission, allowance used up, missing media, 409 conflicts, failed payment), `starter` (at limits, cancellation scheduled, annual), `pro` (Reels capability, export processing, priority support), `pending` (payment confirming), `down` (503), `slow` (2.5 s latency). Checkout ids: `chk_ok`, `chk_fail`, `chk_expired`, anything else stays `pending`.
- Run: `node ~/qa/contract-server/server.mjs`, then `BEEVO_QA_AUTH=1 BEEVO_API_URL=http://127.0.0.1:4010 npx next dev`, and open `/qa-session?scenario=<name>&next=/dashboard`.
- `src/app/qa-session/route.ts` returns 404 unless `qaAuthEnabled()` (dev and the flag set). The session bypass in `requireSession` / `proxy.ts` has the same guard.
- `~/qa/index.html` is a fixed-width iframe harness (`?w=390&p=/dashboard`).

### QA pass results (Phase 2)
- **Smoke test:** all 11 dashboard routes return 200 in all 8 scenarios. Unauthenticated `/dashboard/*` gets a 307 to `/login?next=…`.
- **Overflow sweep:** a same-origin probe loaded 11 routes × 7 widths (360/390/430/768/1024/1280/1440) and flagged any element extending past the viewport. Result: clean for `active` and `issues`.
- **Visual and interaction checks:** overview (rich, issues, no-plan empty states), automations list (mobile cards), detail (permission-expired issue, 409 conflict leaves status unchanged with a clear message, delete confirm with Esc), mobile drawer, Instagram accounts (limit, expired permission with affected automations), billing (on_hold, downgrade confirm with over-limit warning and scheduled change, checkout return pending → verified success), settings (export request → processing → ready → download stream; priority badge from entitlement), and the service-down error state.
- **Fixes made during QA:**
  - Grid children overflowing on mobile: added explicit `grid-cols-[minmax(0,1fr)]` and a `.dash-main .grid > * { min-width: 0 }` safety rule.
  - Header-action errors broke the page-header layout.
  - Invisible outline-danger button: `cn` now uses `tailwind-merge`.
  - Reaching an account or automation limit showed as an error colour: limits now use honey, and only the reply allowance uses coral.
  - Overview account metric now counts allowance usage.
  - Duplicate pending notices on checkout return.
  - Route-handler redirects used the bind host; they now use a relative `Location` via `lib/http/redirect.ts`.
  - The `optional` prop leaked to the DOM from `SelectField`.
  - Plural fixes, plus copy softened where it implied guarantees.
  - The DeleteAccount submit button is now truly `disabled` until the email matches.

---

## 8. Known limitations and launch blockers

- Launch blockers carried over from Phase 1: logo asset, favicon, legal entity details and contact point (DPDP), legal review, backend, Meta app review (and Reels verification), `NEXT_PUBLIC_SITE_URL`, Supabase env vars and email templates.
- There is no team management, by design. Session listing is not shown because Supabase does not expose per-device sessions to the client. "Sign out everywhere" is provided instead.
- Node 20 triggers a deprecation notice from `@supabase/supabase-js`. Deploy on Node 22+.
