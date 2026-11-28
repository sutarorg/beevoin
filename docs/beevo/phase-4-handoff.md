# Phase 4 handoff — internal admin panel

Phase 4 adds a complete internal admin panel at `/admin` and a customer **Settings → Feedback** page. The frontend is finished and QA'd against the contract fixtures in `~/qa/contract-server` (outside the repo). **Every rule that matters for security, money or consent must be enforced by the backend (Phase 5).** The UI only displays what the backend reports and never treats local state as success.

Types: `src/lib/api/admin-contracts.ts` (authoritative; endpoint list in `adminEndpoints`). Services: `src/lib/api/admin.ts`. Server actions: `src/app/actions/admin.ts`. Scope source of truth: `docs/beevo/phase-4-plan.md`.

---

## 1. Routes delivered

| Route | Purpose | Detail views (query param) |
|---|---|---|
| `/admin` | Overview: real counts, recent signups, recent payment events, automation failures, integration health | — |
| `/admin/customers` | Search, filters (status, plan, subscription, verification), sort, pagination | — |
| `/admin/customers/[id]` | Profile, subscription, billing, IG accounts, automations, usage, payments, delivery failures, recent audit, **operations** | — |
| `/admin/subscriptions` | Search, filters (status, plan, interval, cancelling), sort, pagination | — |
| `/admin/payments` | Provider-confirmed payments with chargeback state. Read-only, **no refunds** | — |
| `/admin/automation-logs` | Delivery events, filters, inspector (readable summary, then redacted technical details) | `?event=<id>` |
| `/admin/integrations` | 12 checks with trust-gated badges and recheck | — |
| `/admin/testimonials` | Moderation, evidence, publish gate, admin intake | `?id=<id>`, `?new=1&customerId=<id>` |
| `/admin/audit-logs` | Immutable audit trail, filters, detail | `?entry=<id>` |
| `/dashboard/settings/feedback` | Customer: share feedback, give or withdraw consent | — |

Every filter is held in the URL, so filtered views can be bookmarked and shared. Removable chips and "Clear search and filters" are provided. Tables become cards below `lg` (1024px). The first table column is sticky, and tables scroll inside their frame; the page itself never scrolls sideways (verified at 360/390/430/768/1024/1280/1440 on all 10 routes).

---

## 2. Authorisation (backend MUST enforce)

- **Single authority:** `GET /v1/admin/session` with the user's Supabase access token (`Authorization: Bearer …`). The response must come from the backend's own role table, never from a JWT claim the client can influence.
  - `200 {adminId, name, email, role: "admin", mfa}` → admin.
  - `403` (or `404`) → not an admin. The app calls Next `forbidden()`: a real **HTTP 403** with `src/app/forbidden.tsx`, no admin shell and **no admin data**.
  - `401` → redirect to login (`?reason=expired`) and return to the page afterwards.
  - `5xx`/network failure → the layout shows "Admin access couldn't be confirmed, so no admin data was loaded." No child page renders and no admin data is fetched.
- **There is no frontend `isAdmin` flag.** The layout and every page call `requireAdmin()` (cached per request), and every server action calls `adminActionGate()`, because layouts and pages render in parallel.
- **Every `/v1/admin/*` endpoint must check the admin role itself** and return 403 to non-admins. Write `admin.access_denied` to the audit log (actor = user ID, result `denied`) for each denied call.
- **MFA:** `mfa` reflects Supabase `aal2`. Recommended: require `aal2` for every mutating admin endpoint, returning `403 {code: "mfa_required"}`. The UI shows the backend's message.
- **Verified in QA:** curl as customer scenario `active` → `/admin` and all deep routes return 403 with no customer data in the HTML. Scenario `down` (session 503) → error state, 0 customer records in the HTML.

---

## 3. Conventions (all admin endpoints)

- Success `{data}`. Errors `{message, code?, fieldErrors?, details?}`; put `details.correlationId` on every error so the UI can show "Reference: …".
- HTTP → UI mapping: 400/422 validation (field errors shown inline, focus moves to the first one), 401 login, 403 forbidden, 404 not found, **409 conflict** ("This record changed… Nothing was changed."), 429 rate-limited, 5xx unavailable.
- Lists return `Paged<T> = {items, page, pageSize, total}`; the UI sends `page` and `pageSize=25`. Amounts are integers in **paise**, dates are ISO 8601 UTC, and the UI formats them for Asia/Kolkata.
- **Mutations:** each carries a `requestKey` (UUID per dialog session). The backend must apply each key **once** and return the original result on replay.
- **Responses must never contain:** access or refresh tokens, Meta tokens, API keys, webhook secrets, passwords, card numbers, private-message bodies, comment text or commenter usernames (masked IDs only). Full provider references must not appear either: send `MaskedRef {display: "pay_…_170", url}`, and set `url` only when it is an https provider-dashboard link.

---

## 4. Endpoints

### Read

| Method & path | Query | Returns | Backend notes |
|---|---|---|---|
| `GET /v1/admin/session` | — | `AdminSession` | See §2. |
| `GET /v1/admin/overview` | — | `AdminOverview` | All counts computed from real records. "Confirmed private replies" counts only replies Meta accepted. "Integration health" items follow the trust rule in §6. |
| `GET /v1/admin/customers` | `q, status, plan (PlanId\|"none"), subscription, verified (yes\|no), sort, page, pageSize` | `Paged<AdminCustomer>` | `q` matches name, email or ID. |
| `GET /v1/admin/customers/{id}` | — | `AdminCustomerDetail` | **Writes `customer.viewed`** (PII access audit). Includes `recentAudit`. |
| `GET /v1/admin/subscriptions` | `q, status, plan, interval, cancelling, customerId, sort, page, pageSize` | `Paged<AdminSubscription>` | `renewsAt` only when Dodo has confirmed it; otherwise null ("Not confirmed"). |
| `GET /v1/admin/payments` | `q, status, dispute (any\|open\|none), plan, customerId, from, to (YYYY-MM-DD), sort, page, pageSize` | `Paged<AdminPayment>` | **Only rows created from verified Dodo webhooks.** No refund fields or states. `dispute` reflects Dodo dispute events (opened, challenged, accepted, cancelled, expired, won, lost). |
| `GET /v1/admin/automation-logs` | `q (correlation/event/automation ID or customer email), outcome, classification, customerId, accountId, automationId, from, to, page, pageSize` | `Paged<AutomationLogEvent>` | — |
| `GET /v1/admin/automation-logs/{id}` | — | `AutomationLogDetail` | Timeline plus **redacted** `metaResponse` (HTTP status, error code/subcode/type, fbtrace ID, short message). Never the reply body, comment text or commenter identity. |
| `GET /v1/admin/integrations` | — | `IntegrationReport` | See §6. |
| `GET /v1/admin/testimonials` | `q, state, page, pageSize` | `Paged<TestimonialSummary>` | — |
| `GET /v1/admin/testimonials/{id}` | — | `Testimonial` | Includes server-computed `publishChecks` and `history`. Evidence `fileUrl` must be a **short-lived signed URL** from private storage. |
| `GET /v1/admin/audit-logs` | `q (correlation ID, target ID, admin email), action, result, targetType, from, to, page, pageSize` | `Paged<AuditEntry>` | — |
| `GET /v1/admin/audit-logs/{id}` | — | `AuditEntry` | — |

### Mutations

| Method & path | Body | Returns | Backend rules |
|---|---|---|---|
| `POST /v1/admin/customers/{id}/operations` | `AdminOperationRequest {operation, reason (10–500), requestKey}` | `AdminOperationResult {operation, status: completed\|queued, message, auditId, correlationId}` | See §5. |
| `POST /v1/admin/integrations/{key}/check` | `{requestKey}` | `IntegrationCheck` | Runs the real health check. Writes `integration.checked`. Only for checks with `canRecheck: true`. |
| `POST /v1/admin/testimonials` (multipart) | `customerId, text, publicName, publicRole, evidenceKind (email\|screenshot\|document), evidenceDescription, file, requestKey` | `Testimonial` | **Admin intake.** See §7. |
| `POST /v1/admin/testimonials/{id}/transitions` | `{action, note, version, requestKey}` | `Testimonial` | See §7. Stale `version` → 409 `version_conflict`. |
| `POST /v1/admin/testimonials/{id}/evidence` (multipart) | `kind, description (10–500), file?, version, requestKey` | `Testimonial` | `file` is required for `screenshot` and `document`. PNG/JPEG/WebP/PDF, ≤ 5 MB; verify magic bytes, not just the MIME type. Store privately. |

### Customer side (dashboard)

| Method & path | Body | Returns | Backend rules |
|---|---|---|---|
| `GET /v1/testimonials` | — | `CustomerTestimonial[]` | The caller's own records only. |
| `POST /v1/testimonials` (multipart) | `text (20–600), publicName (2–60), publicRole (≤80), materialConnection (yes\|no), materialDetails (≥3 if yes), consentVersion, consent=given, requestKey, portrait? (PNG/JPEG/WebP ≤ 2 MB), portraitRights=granted (required if portrait)` | `CustomerTestimonial` | New record → `pending_review`, `source: customer_form`. Store the consent timestamp, wording version and the exact text/name/role the consent covers. |
| `POST /v1/testimonials/{id}/consent` | `{action: "give", requestKey, consentVersion, materialConnection: {received, details\|null}}` or `{action: "withdraw", requestKey}` | `CustomerTestimonial` | Only the owning customer. **Give:** records consent plus the material-connection declaration; a `consent_required` record moves to `pending_review`. **Withdraw:** sets `consent.withdrawnAt`, and if the record is published it **must be unpublished immediately** (state `unpublished`, with a history entry). |

Current consent wording version: `testimonial-consent-v1` (`src/lib/admin/consent.ts`). Change the version whenever the checkbox wording changes.

---

## 5. Customer operations (standard set)

All of them require a reason (10–500 characters) and run only on the backend. Each one writes exactly one audit entry (success **or** failure) in the same transaction as the change.

| `operation.type` | Extra fields | Backend must | Audit action |
|---|---|---|---|
| `suspend` | `confirmEmail` (must equal the customer's email, case-insensitive) | Block sign-in (revoke Supabase sessions), pause all automations, keep all data and leave the subscription unchanged | `customer.suspended` |
| `reactivate` | — | Restore sign-in. Automations stay paused until the customer resumes them (recommended) | `customer.reactivated` |
| `resend_verification` | — | Resend the Supabase verification email; 409 if already verified | `customer.verification_resent` |
| `sync_subscription` | — | Read subscription and payment state from Dodo and reconcile. **Never charges, cancels or changes anything at Dodo** | `subscription.synced` |
| `disconnect_instagram` | `accountId`, `confirmUsername` (must equal `@username`) | Revoke and delete the stored Meta token, mark the account disconnected and pause its automations | `instagram.force_disconnected` |
| `pause_automation` | `automationId` | Pause that automation only | `automation.admin_paused` |

Return `status: "queued"` when the work is asynchronous (e.g. a Dodo sync); the UI says so instead of claiming completion.

---

## 6. Integrations — trust rule

Keys: `meta_app, meta_oauth, meta_permissions, meta_webhook, posts_capability, reels_proof, dodo_config, dodo_merchant_review, resend, supabase_auth, database, storage`.
Statuses: `operational, needs_attention, not_configured, pending_approval, blocked, unverified, error`.

- The UI shows **"Operational" (green) only when** `status = operational` **and** `evidence.kind ∈ {health_check, recorded_approval}` **and** `evidence.checkedAt` is set. Anything else the backend calls operational is shown as **"Unverified"** (`src/lib/admin/integrations.ts`, unit-tested).
- `reels_proof`, `posts_capability`, `dodo_merchant_review` and `meta_app` additionally require `recorded_approval`. A health check is not enough for them.
- **Reels remain disabled for every customer until `reels_proof` has a recorded approval** (a Reel comment event followed by a confirmed private reply, end-to-end). The backend must gate `capabilities.reels` on that record.
- `details` holds non-secret facts only (e.g. "App ID ending 4821"). Never return keys, secrets or tokens.

---

## 7. Testimonials — moderation and publish gate

States: `pending_review, evidence_required, consent_required, approved, rejected, published, unpublished`.

**Allowed transitions** (the backend validates them; invalid ones → 409 `invalid_transition`):

| From | Actions |
|---|---|
| `pending_review` | approve, request_evidence, request_consent, reject |
| `evidence_required` | approve, request_consent, reject |
| `consent_required` | approve, request_evidence, reject |
| `approved` | publish, reject |
| `published` | unpublish |
| `unpublished` | publish, reject |
| `rejected` | — |

**Backend-enforced rules:**
1. **Approve requires at least one evidence item** (409 `publish_requirements_unmet`). Approval means "the evidence is genuine". The UI disables Approve and states the reason.
2. **Publish gate** (recompute on every publish; 409 `publish_requirements_unmet` with the unmet list):
   - at least one evidence item;
   - consent `given`, not withdrawn, and covering the **current** text, public name and role (`coversCurrentContent`);
   - material connection **declared by the customer** (CCPA 2022 / ASCI); if `received`, the public display must show the disclosure;
   - portrait rights `granted` if a portrait exists (no generated portraits, ever);
   - approved by an admin.
3. **Customer wording is immutable for admins.** No endpoint may let an admin edit `text`, `publicName` or `publicRole`. Any change by the customer invalidates consent coverage.
4. **Admin intake** (`POST /v1/admin/testimonials`): verbatim text (20–600 characters), publicName (2–60), publicRole (≤80), evidenceKind, evidenceDescription (10–500) and the **required** original file. The record **always starts as `consent_required`** with `source: "admin_recorded"`. An admin can never create consent or the material-connection declaration; only the customer can, from Settings → Feedback. Notify the customer (email via Resend) that feedback awaits their review.
5. `request_evidence` / `request_consent` notes are customer-visible (`customerNote`); approve/reject/publish/unpublish notes are internal.
6. `version` increments on **every** change (it is a record revision for optimistic concurrency, not a text version).
7. **No seeding.** Do not import earlier drafts, sample quotes or generated testimonials. The public site shows only `published` records.
8. Audit actions: `testimonial.recorded`, `testimonial.evidence_added`, `testimonial.<action>` for each transition, `testimonial.consent_given`, `testimonial.consent_withdrawn`.

---

## 8. Audit log requirements

- **Generated by the backend only**, in the same DB transaction as the change it records. The frontend never writes audit rows.
- **Immutable:** append-only table. A Postgres trigger rejects `UPDATE`/`DELETE`, and the application role has `INSERT`/`SELECT` only.
- Fields (`AuditEntry`): `id, occurredAt, actor {type admin|system, id, email, name}, action, target {type, id, label}, result success|failure|denied, reason, correlationId, metadata (flat, redacted), changes [{field, before, after}] (redacted)`.
- Events: `customer.viewed`, `customer.suspended`, `customer.reactivated`, `customer.verification_resent`, `subscription.synced`, `instagram.force_disconnected`, `automation.admin_paused`, `integration.checked`, `testimonial.*`, `admin.access_denied`.
- Failed and denied attempts are logged too (`result: failure|denied`).
- No secrets, tokens or message bodies; minimal PII. Retention: 90 days online and 12 months archived, unless legal review decides otherwise.
- Return `auditId` and `correlationId` in every mutation response, and `details.correlationId` in every error.

---

## 9. Money rules

- **No refunds anywhere in Beevo:** no refund endpoint, field, state, button or policy. `/refund-policy` 308-redirects to `/cancellation-policy` (the wording needs legal review).
- Payment and subscription state changes **only** through verified Dodo webhooks (Standard Webhooks signature, idempotent on event ID, safe with out-of-order delivery). The admin "Re-sync" only reads from Dodo.
- Chargebacks are shown as Dodo reports them; admins respond in the Dodo dashboard.

---

## 10. QA performed (Phase 4)

Fixtures: `~/qa/contract-server/admin.mjs` (scenarios `admin`, `admin_empty`, `admin_fail`, `admin_down`; any customer scenario → 403). Sign in through `/qa-session?scenario=<name>&next=/admin…` (dev only, `BEEVO_QA_AUTH=1`).

- **Authorisation:** customer → 403 with no data (curl, all routes); admin → access; session down → error with no data; direct deep links work.
- **Customers:** filter and chip (on hold → 7), search ("customer4" → 10), pagination (51–57 of 57), detail page.
- **Suspend:** the dialog requires a reason plus the typed email; the result shows the Suspended badge, the reason and Reactivate; the audit entry appears in the list and detail with its correlation ID.
- **Payments:** dispute filter shows lost/won/challenged with updated time and reason.
- **Automation logs:** `?event=qa_evt_044` shows the readable summary first, then the redacted Meta response.
- **Integrations:** a backend "operational" claim backed only by a manual note is shown as **Unverified**; Reels proof unverified; Dodo not configured; recheck returns a result message.
- **Testimonials:** publish with all checks met → Published; consent missing → no Publish button and the unmet list shown; no evidence → Approve disabled with the reason; intake prefilled from `customerId`, with field validation.
- **Customer feedback:** consent validation (answer plus checkbox); give consent → "In review · Permission given" with timestamp and declaration.
- **Failed mutations (`admin_fail`):** 503 (re-sync) shows a reference and keeps the input; 409 (approve) shows "This record changed"; 422 (evidence) puts the server field error on the file input.
- **Empty states (`admin_empty`):** zero counts and explicit empty states on the overview, lists and integrations; data endpoints down (`admin_down`) → error state with retry.
- **Responsive:** no page-level horizontal overflow on any of the 10 routes at 360/390/430/768/1024/1280/1440 (automated sweep); mobile cards, two-up filters and an accessible navigation drawer (dialog, current page, identity).
- `tsc`, `eslint`, `npm test` (31/31) and `next build` all pass.

**Defects found and fixed during QA:** page-level horizontal scroll (grid min-width blowout; the table scroller and copy chips were also made positioning contexts so nothing inside can escape the scroller); Approve offered without evidence; the "Version" label misdescribing the record revision; settings breadcrumb showing "feedback" in lowercase; consent errors not clearing on change; nav and metric links lacking a robust accessible name; overly tall mobile cards and filters.

---

## 11. Open items / launch blockers (carried forward)

- Backend implementation of everything above (Phase 5), including role table, audit triggers, private storage, signed URLs and Resend notifications.
- Legal review: policies, especially the no-refund cancellation wording, and the testimonial consent text.
- Meta app review and **Reels proof** recording; Dodo merchant review.
- Not re-verified in Phase 4 (from the Phase 3 handoff): builder `b_lost`, conflict display, some builder validations in the browser, and a possible "Choose a plan" banner under `down`.
- Deploy on Node 22+ (Supabase SDK deprecates Node 20).
