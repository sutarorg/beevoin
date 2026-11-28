# Beevo — Phase 6 bug log

Status as of **28 Nov 2026**. Everything below was found by using the app like a customer or admin, against the **local stack**: the real Next.js production build (`next start`) and the real NestJS API with real PostgreSQL 17 migrations. The Supabase Auth, Meta, Dodo and Resend endpoints are **test-only emulators** (owner decision "Proceed locally"). Bugs that only real providers can surface are therefore **not** covered here; see the launch checklist for the BLOCKED items.

Severities for B-012–B-014 were set when each bug was found. The others are assigned in this log.

Severity scale:
- **P0:** data loss, security breach, wrong charge, or duplicate DM.
- **P1:** a core journey is blocked, or the product contradicts its own safety promise.
- **P2:** wrong or misleading information, or a dead end with a workaround.
- **P3:** cosmetic or copy.

**Current count:** 11 bugs with a record (B-002, B-004–B-006, B-008–B-014), all 11 fixed and retested. **0 open P0, 0 open P1.** One item is still unverified: B-013 at a phone width (the QA browser can't be resized).

| ID | Sev | Title | Area | Status |
|---|---|---|---|---|
| B-001 | — | *No reproduction on record* | — | See note |
| B-002 | P2 | Email confirmation link dropped the plan the customer chose and landed on `/dashboard` | Auth | Fixed · retest PASS |
| B-003 | — | *Presumed: missing Instagram OAuth callback route. The original record is lost* | Instagram | See note |
| B-004 | P2 | First payment not linked to its subscription, so Billing showed "No payment yet" after paying | Billing | Fixed · retest PASS |
| B-005 | P2 | An unconfirmed (AMBIGUOUS) private reply was shown with a blank reason | Deliveries | Fixed · retest PASS |
| B-006 | P1 | The D2 safety actions (retry, reconcile, mark not delivered) had backend endpoints but no UI | Deliveries / Admin | Fixed · retest PASS (customer + admin) |
| B-007 | — | *No reproduction on record* | — | See note |
| B-008 | P2 | Meta data-deletion status URL pointed at `/help`; there was no status page | Compliance | Fixed · retest PASS |
| B-009 | P2 | A signed-in visitor opening `/signup?plan=…` lost the chosen plan | Auth | Fixed · retest PASS |
| B-010 | P2 | Login as an unconfirmed user was a dead end (no way to get a new link) | Auth | Fixed · retest PASS |
| B-011 | P2 | Admin timeline rewrote history: an unconfirmed send later reconciled was shown as "Instagram confirmed" at the original time | Admin | Fixed · retest PASS |
| B-012 | P2 | A reply an admin marked "not delivered" still read "Unconfirmed — may have arrived" to customer and admin, and re-offered the actions | Deliveries / Admin | Fixed · retest PASS |
| B-013 | P3 | Admin Operations result notice overflowed the card (horizontal scroll at 1280px) | Admin | Fixed · PASS at 1280px; phone width pending |
| B-014 | P3 | Admin "Retry failed replies" took no reason and no request key (audit reason null) | Admin | Fixed · retest PASS |

Also fixed, but not counted as separate bugs:
- `resultTitle`: retry results were only announced to screen readers; there is now a visible notice.
- Copy: the data-deletion no-code heading said "Enter the link" on a page with no input. It now says "Open the link". Source is fixed; the visual retest happens with the next build.

> **Note on B-001, B-003 and B-007.** These ids were reserved earlier in Phase 6, but no reproduction, root cause or test referencing them exists in the source, tests or QA notes. They are listed so the numbering stays honest. Nothing is claimed about them. If the owner remembers them, they should be re-opened with fresh steps.

---

## B-002 — Confirmation link lost the chosen plan (P2)

- **Repro:**
  1. `/signup?plan=growth&billing=annual`
  2. Sign up
  3. Open the confirmation email link from the inbox
  4. Expected `/dashboard/billing?plan=growth&interval=annual`; got `/dashboard` with no plan preselected.
- **Root cause (two layers):**
  1. The nested `next` was dropped.
  2. In v2, after the first fix, the email's absolute `next` was `http://localhost:3000/…`. Behind `next start -H 0.0.0.0` (and any proxy) the request origin was `http://0.0.0.0:3000`, so the same-origin check rejected the destination. The unit test passed because it used a fixture origin.
- **Fix:** `confirmDestination(nextRaw, origins[], fallback)` trusts `site.url` plus the request origin; `auth/confirm/route.ts` passes both.
- **Regression test:** `src/lib/auth/redirect.test.ts` (site-URL vs request-origin mismatch).
- **Retest:** kiran.qa signup on 28 Nov → the real inbox link landed on the billing page with the chosen plan. **PASS.**
- **Lesson:** always retest with the actual inbox link, not a fixture.

## B-004 — First payment not linked (P2)

- **Repro:** a successful Dodo test checkout led to Growth Active, but Billing → "Last payment" said no payment yet.
- **Root cause:** Dodo delivers `payment.succeeded` **before** `subscription.active` for the first charge. The payment arrived when no subscription row existed, so it was stored unlinked and never adopted.
- **Fix:**
  - Migration `20261127000300_payment_provider_subscription` stores the provider subscription id on the payment.
  - `applySubscription` adopts orphan payments and their last-payment status.
- **Regression test:** `backend/test/integration/billing.test.ts`, "B-004: a first payment delivered before its subscription is adopted…".
- **Retest:**
  - **Webhook path:** kiran.qa, Growth annual. `payment.succeeded` was applied before `subscription.active`, and the payment is linked.
  - **Poll path (webhook delayed):** neha.qa, Pro monthly. activated through the checkout-status poll. **PASS.** Webhook dedupe on the delayed path is **not yet tested**.
  - The delayed-webhook path confirmed the plan via a server-side fetch from Dodo, not the `status=active` return URL.
- **Known QA-data artefact:** asha.owner's two payments predate the migration and stay unlinked. The product has never been deployed, so no production rows can be in that state.

## B-005 — Unconfirmed reply had a blank reason (P2)

- **Repro:** a `timeout_sent` fault leaves the reply AMBIGUOUS; the delivery row showed no explanation.
- **Fix:** an `outcome_unknown` reason, an "Unconfirmed" badge, and an explanation that Beevo won't resend.
- **Regression test:** `src/lib/dashboard/retry.test.ts` (B-005, plus contract parity of every backend reason).
- **Retest:** **PASS.**

## B-006 — D2 actions had no UI (P1)

- **Repro:** owner decision D2 promises "Retry eligible failed replies" (customer and admin), "Check with Instagram" and "Mark as not delivered". The endpoints existed, but no page could call them.
- **Fix:**
  - Customer `RetryButton` on the automation page.
  - Admin `ReplyResolution` in the automation-log inspector.
  - Admin customer-page retry operation.
- **Retest:**
  - **Customer retry:** vik.rate → "Retried 1 comment: 1 reply sent." Repeated on 28 Nov with yash.retry → visible "Retry finished" notice. **PASS.**
  - **Check with Instagram, delivered** (tara.amb, `timeout_sent`): attempt → Sent; the reservation was confirmed; audit `reply.reconciled {found:true}`. **PASS.**
  - **Check with Instagram, not found** (uma.lost, `timeout_not_sent`): the "stays unconfirmed" message appeared and nothing changed; audit `{found:false}`. **PASS.**
  - **Mark as not delivered:**
    - After confirming, the reservation was released and nothing was resent.
    - Audit `reply.resolved_not_sent` stores the reason in `audit_logs.reason`. **PASS.**
  - **Admin retry:** see B-013 + B-014.

## B-008 — Data-deletion status page (P2)

- **Fix:**
  - `/data-deletion` page.
  - The backend returns `{url: <web>/data-deletion?code=…, confirmation_code}`, which is exactly the shape Meta requires.
  - `GET /v1/webhooks/meta/data-deletion/:code` reads the status.
- **Retest (28 Nov):** signed urlencoded request → 200 with code `i_y451cO8RcG0AsD`. Opening that exact URL showed "Deletion completed", the code, and the time.
  - An unknown code shows "We couldn't find that request".
  - A `<script>` payload as the code is treated as no code (nothing echoed, no dialog).
  - No code shows instructions.
  - A forged signature gets 400. **PASS.**

## B-009 — Signed-in `/signup?plan=` lost the plan (P2)

- **Fix:** `signedInRedirect` carries `plan` and `billing` to `/dashboard/billing?plan=…&interval=…`.
- **Regression test:** `src/lib/auth/redirect.test.ts`.
- **Retest:** a signed-in account opening `/signup?plan=…` kept the plan. **PASS.**

## B-010 — Unconfirmed login dead end (P2)

- **Repro:** logging in as an unconfirmed user showed "Please confirm your email first" with no way forward.
- **Fix:**
  - `authFailure` carries a reason, `reason: "email_not_confirmed"`.
  - `LoginForm` shows "Send a new confirmation link", via the `resendConfirmation` action. Its messages don't reveal whether an account exists and handle rate limits.
- **Regression test:** `src/lib/auth/auth-errors.test.ts`.
- **Retest:** a new email arrived; the link landed on `/dashboard/billing`. **PASS.**

## B-011 — Admin timeline rewrote history (P2)

- **Repro:**
  1. Admin opens tara.amb's AMBIGUOUS log and clicks "Check with Instagram" (found).
  2. The timeline's original 11:13 pm entry changed to "Private reply sent · Instagram confirmed the private reply", but at 11:13 Instagram had given **no** answer.
- **Root cause:** `admin.service.ts` labelled each attempt's finish entry from the attempt's *current* state. Reconciliation updates the row in place.
- **Fix:**
  - New pure `attemptTimeline()` in `backend/src/modules/admin/attempt-timeline.ts`. `reconciledAt` proves the original outcome was "no definite answer", because both reconcile paths only leave AMBIGUOUS.
  - A new `reply_unconfirmed` log stage (contract and labels "Delivery unconfirmed"), so AMBIGUOUS is never displayed as "failed".
- **Regression tests:** `backend/test/unit/attempt-timeline.test.ts` (6 cases) and an assertion in `meta-lifecycle.test.ts`.
- **Retest:** tara's timeline now shows "Delivery unconfirmed" at the original time, followed by a separate admin-check entry saying the reply was delivered. **PASS.**

## B-012 — "Marked not delivered" still read as "may have arrived" (P2)

- **Repro:**
  1. Admin marks uma.lost's AMBIGUOUS reply as not delivered.
  2. Even after a reload, the inspector says "Unconfirmed — … It may have arrived" and still offers "Check with Instagram" / "Mark as not delivered".
  3. The customer's delivery history said the same.
- **Root cause:** `resolveNotSent` wrote `state FAILED, reason outcome_unknown`. `publicReason()` passes the reason through, so every view showed the AMBIGUOUS copy, and the admin view showed the resolution panel. The data itself (reservation released, never resent) was correct.
- **Fix:**
  - New `DeliveryReason` `marked_not_delivered`, added in migration `20261128000100_…` with the backfill in a separate `20261128000200_…`, because Postgres can't use a new enum value in the transaction that adds it.
  - `resolveNotSent` writes the new reason.
  - New customer copy: "…our team confirmed it wasn't delivered. It doesn't count towards your allowance and won't be resent".
- **Regression tests:**
  - `meta-lifecycle.test.ts` checks the DB reason, the admin DTO (outcome and reason), the timeline tail, and the audit reason.
  - **Verified failing with the fix reverted** (expected `marked_not_delivered`) and passing with it.
  - `src/lib/dashboard/retry.test.ts` B-012.
- **Retest:** the inspector shows "Not sent — … won't be resent", the actions are gone, the timeline ends "Admin marked the reply as not delivered", and the customer sees the same copy. **PASS.**

## B-013 + B-014 — Admin retry: overflowing notice (B-013) and no reason or request key (B-014), both P3

- **Repro:** admin → asha → "Retry failed replies" → "Retry now".
  - The result notice was 340px wide in a column about 300px wide, so the whole Operations card overflowed and the page scrolled horizontally at 1280px.
  - The panel says "Each one needs a reason, runs on the backend and is written to the audit log", yet this operation asked for none: its audit row had `reason: null` and no request key.
- **Fix:**
  - **Behaviour:** the retry is now the `retry_replies` customer operation through `POST /v1/admin/customers/:id/operations`. That route requires a 10–500 character reason, applies a request key once (double submits are idempotent), blocks staff accounts, audits success and failure, and keeps the tighter 10 / 10 min retry budget. The reason-less `/replies/retry` route was removed.
  - **UI:** the button is now the standard `OperationButton`.
  - **Layout:** the notice is `w-[340px] max-w-full`; the admin `Op` grids use `minmax(0,1fr)`; `CardHeader` wraps its action on narrow widths (this also protects the customer retry at 360px).
- **Regression tests:**
  - `replies-eligibility.test.ts`:
    - a short reason → 422;
    - unknown fields → 422;
    - wrong customer's automation → 404;
    - customer token → 403;
    - same request key → same audit id;
    - the audit stores the reason;
    - the old route → 404.
  - `attempt-timeline.test.ts` pins the summary wording to the web app's.
- **Retest:** xia.retry, reason entered → "Done · Retried 1 comment: 1 reply sent." (reference `02a8f844-…`). The card is contained at 1280px. Audit `customer.retry_replies` has the reason and request key. Totals: emulator 6 messages = 6 confirmed, 0 reserved. **PASS.**
- **Known behaviour:** one admin retry writes **2** audit rows with the same correlation id. They are `customer.retry_replies` (with the reason) and the inner `replies.retry_requested` (reason null). Acceptable, because the outer row carries the reason; it could be deduplicated later.
- **Retry eligibility, by design:** only RECEIVED comments older than 60s, or FAILED with `rate_limited`/`instagram_error`. `marked_not_delivered` and `outcome_unknown` are never retried, which keeps the no-duplicate-DM promise.

---

## Regression suite after the last fix (28 Nov)

| Suite | Result |
|---|---|
| Backend `npm test` (real Postgres, real migrations) | **86 / 86** |
| Web `npm test` | **48 / 48** |
| Backend typecheck · lint · build | 0 · 0 · 0 |
| Web `tsc --noEmit` · eslint · `next build` | 0 · 0 · 0 |

## Observed, not yet classified

- If a data-deletion request matches no account, the status page still says automations "were stopped". Accurate but could mislead; consider neutral copy.
- Customer actions in the audit can be labelled "Admin" (`auditDto` passes `actorType` through). This is contract drift, and fixing it is scheduled.
- Deauthorize callback, retested 28 Nov: urlencoded 200, JSON 200, wrong secret 400 `signature_invalid`, unknown field 422.
