# Phase 4 — Admin panel: plan, contracts and permission model

Written before implementation, 27 Nov 2026. This plan is the source of truth for scope. The handoff (`phase-4-handoff.md`) records what was built.

## Owner decisions (ask_user, 27 Nov 2026)
1. **Customer operations (standard set):**
   - suspend or reactivate a customer (suspending pauses their automations)
   - resend the verification email
   - re-sync the subscription from Dodo
   - force-disconnect an Instagram account
   - pause one automation

   Each operation needs confirmation, a written reason and an audit entry, and only the backend executes it.
2. **No refunds anywhere in Beevo.** There is no refund policy.
   - The admin panel has no refund controls and shows no refund states.
   - Card-network **disputes (chargebacks)** are started by the cardholder's bank, not by Beevo. They are shown read-only as Dodo reports them.
   - The public `/refund-policy` page becomes `/cancellation-policy` ("payments are non-refundable"), and the old URL redirects there with a 308. Every "refund policy" link and phrase is removed. The wording needs **legal review**.
3. **Testimonials:**
   - Customers submit them from a new dashboard form at `/dashboard/settings/feedback`, with explicit consent and a declaration of any material connection.
   - Admins moderate them. Admins can attach evidence but **can never edit the customer's words**.
4. **Admin authority comes from the Beevo API.**
   - Next.js calls `GET /v1/admin/session` with the user's Supabase token, and the backend checks its own role table.
   - On a 403, the route calls `forbidden()`: HTTP 403 from the root `forbidden.tsx`, with no admin shell and no admin data.

## Research takeaways (applied)
- **Audit log** (OWASP A09, logging cheat sheet):
  - Record actor, action, target, before/after, time, request (correlation ID) and outcome.
  - Write the entry in the same transaction as the change, and keep the store append-only (the app role has INSERT only).
  - No secrets or unnecessary personal data. Few readers. Log failed and denied attempts too.
- **Tables:**
  - Semantic `<table>` with a caption, `scope` and `aria-sort`, and a live result count.
  - Filters live in the URL and persist across pages, with removable active filters and a "clear" path out of an empty result.
  - On small screens the most important fields come first, and actions are never swipe-only.
- **Destructive actions:**
  - A modal confirmation that names the target, a required reason, and type-to-confirm for suspend and disconnect.
  - Pending state, duplicate clicks ignored, and the outcome shown only after the server responds.
- **Dodo:**
  - Payment events: `succeeded`, `failed`, `processing`, `cancelled`.
  - Dispute events: `opened`, `challenged`, `accepted`, `cancelled`, `expired`, `won`, `lost`.
  - Webhooks are signed (Standard Webhooks) and must be ordered by timestamp.
- **Testimonials in India:**
  - CCPA *Guidelines for Prevention of Misleading Advertisements and Endorsements, 2022* and the ASCI Code apply.
  - A testimonial must reflect a genuine, current experience, and any material connection must be disclosed.
  - It must not be selectively presented to mislead.
  - Hence evidence plus express consent plus a material-connection flag before publication.

## Routes (all `noindex`, dynamic)
| Route | Purpose | Main APIs |
|---|---|---|
| `/admin` | Overview: real counts, recent signups, payment events, automation failures, integration health | `GET /v1/admin/overview` |
| `/admin/customers` | Search (ID/name/email), filters (status, plan, subscription, verification), sort, pagination | `GET /v1/admin/customers` |
| `/admin/customers/[id]` | Profile, subscription, billing, Instagram accounts, automations, usage, payments, delivery failures, operations, recent audit | `GET /v1/admin/customers/:id`, `POST …/operations` |
| `/admin/subscriptions` | Subscription register | `GET /v1/admin/subscriptions` |
| `/admin/payments` | Provider-confirmed payments with dispute state | `GET /v1/admin/payments` |
| `/admin/automation-logs` (`?event=`) | Delivery pipeline events and an inspector | `GET /v1/admin/automation-logs[/:id]` |
| `/admin/integrations` | Verified integration state and re-check | `GET /v1/admin/integrations`, `POST …/:key/check` |
| `/admin/testimonials` (`?id=`) | Moderation queue and a review panel | `GET/POST /v1/admin/testimonials…` |
| `/admin/audit-logs` (`?entry=`) | Read-only audit history and a detail panel | `GET /v1/admin/audit-logs[/:id]` |
| `/dashboard/settings/feedback` | Customer side: submit a testimonial, view its state, withdraw consent | `GET/POST /v1/testimonials…` |

## Permission boundaries
- **Roles:**
  - `customer` is everyone by default.
  - `admin` is granted only in the backend's role table, never through Supabase user metadata (which users can write).
- **Next.js:**
  - `proxy.ts` sends anyone who isn't signed in on `/admin/**` to log in.
  - The admin layout and **every admin page and action** call `requireAdmin()`. It is cached per request and asks the backend.
  - Pages fetch data only after the check passes, because layouts and pages render in parallel.
  - There is no client-side `isAdmin` flag.
- **Backend (Phase 5):**
  - Every `/v1/admin/**` endpoint checks the admin role itself and returns 403 for customers.
  - Admin reads of customer records are scoped and logged.
  - Customer endpoints never accept admin overrides.
- **Never shown to admins:** passwords, OAuth access or refresh tokens, Dodo or Resend or Supabase secrets, webhook signing secrets, full card numbers, the content of private-reply messages that were sent beyond the configured template, or raw Meta payloads containing other users' data.
  - Commenter usernames are omitted. Only the commenter's IG-scoped ID is shown, masked.
  - Comment text is not stored for admins.

## Sensitive actions → audit events (backend-generated, append-only)
| Action | Event | Confirmation |
|---|---|---|
| Suspend customer | `customer.suspended` | reason + type the customer email |
| Reactivate customer | `customer.reactivated` | reason |
| Resend verification email | `customer.verification_resent` | reason |
| Re-sync subscription from Dodo | `subscription.synced` | reason |
| Force-disconnect Instagram | `instagram.force_disconnected` | reason + type the @username |
| Pause automation | `automation.admin_paused` | reason |
| Re-run integration check | `integration.checked` | none (read-only side effect) |
| Testimonial: request evidence / request consent / approve / reject / publish / unpublish / add evidence | `testimonial.<action>` | reason/note (approve, reject, publish and unpublish need confirmation) |
| Admin access denied | `admin.access_denied` | — (backend logs 403s) |
| Admin views a customer record | `customer.viewed` | — |

Every result has `success`, `failure` or `denied`, plus a `correlationId`.

## Status rules
- **Integration badge:**
  - "Operational" (mint) appears only if the backend reports `operational` **and** the evidence is a `health_check` or `recorded_approval` with a `checkedAt`.
  - Anything else is downgraded to "Unverified".
  - Enforced in `src/lib/admin/integrations.ts` (unit tested).
- **Reels:**
  - The "Reels proof" check is never Operational unless a recorded approval exists (Phase 5 must record both the comment event and the full private-reply flow).
  - The UI states that Reels stay disabled until then.
- **Testimonial publish gate (backend authoritative; the UI shows a checklist):**
  - at least one evidence item
  - valid consent (given, not withdrawn, and covering the current text, name and role)
  - material connection declared
  - the portrait, if any, has its rights granted
  - the testimonial is approved by an admin

## QA
- Contract server scenarios:
  - `admin`: populated QA records, all labelled "QA".
  - `admin_empty`: empty database.
  - `admin_fail`: mutations fail with 409/422/503.
  - `admin_down`: 503.
  - Every customer scenario returns 403 on `/v1/admin/*`, which covers the customer-denied case.
- Widths: 360/390/430/768/1024/1280/1440.
