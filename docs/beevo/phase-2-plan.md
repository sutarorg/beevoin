# Beevo — Phase 2 plan: customer dashboard

_Written before implementation. The final state is recorded in `phase-2-handoff.md`._

## Decisions (confirmed by owner, 27 Nov 2026)
- **Auth:** Supabase Auth via `@supabase/ssr`, configured with env vars (`NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`). Without them, sign-in shows "Authentication isn't configured" and `/dashboard/*` redirects to `/login`.
- **Phase 1 auth forms** (login/signup/forgot/reset) move to Supabase Auth.
- **Payments:** the backend creates a Dodo checkout session and the dashboard redirects to it. When the user returns, the dashboard polls a backend checkout status, which only becomes `succeeded` after a verified Dodo webhook.
- **Visual QA:** a standalone contract server (`~/qa/contract-server`, outside the app, never imported) answers the documented API with labelled test records. A QA session bypass only works in `next dev` with `BEEVO_QA_AUTH=1`.

## Research notes applied
- **Supabase (2026):**
  - Uses publishable keys (`sb_publishable_…`; legacy anon keys still work).
  - `proxy.ts` (Next 16 rename of middleware) refreshes the session cookie on each request.
  - `getClaims()` verifies the JWT signature; `getSession()` must not be trusted on the server.
  - Email links use `token_hash` and `verifyOtp` at `/auth/confirm`.
  - `updateUser({ password })` may require `reauthenticate()` and a nonce when "secure password change" is on (error `reauthentication_needed`).
- **App UX:**
  - Stable navigation with a clear active state.
  - A status-first overview: health, then running, then usage, then action needed.
  - Tables become cards on small screens.
  - Destructive actions use a native `<dialog>` (top layer, built-in focus containment, Esc).
  - Skeletons for page loads; inline button pending states for operations.
  - The status only changes after the server confirms.
- **Phase 1 lesson:** never put fixed overlays inside a `backdrop-filter` parent.

## Page map
| Route | Purpose | Main data |
|---|---|---|
| `/dashboard` | Health, running automations, usage, required actions | `GET /v1/dashboard/overview` |
| `/dashboard/automations` | Search, filter, sort, paginate; pause/resume/delete | `GET /v1/automations` |
| `/dashboard/automations/new` | Create (account, media, trigger, reply); save draft or publish | accounts, media |
| `/dashboard/automations/[id]` | Full config, exact reply, issues, delivery history | automation, deliveries |
| `/dashboard/automations/[id]/edit` | Edit with optimistic-concurrency `version` | automation, accounts, media |
| `/dashboard/instagram` | Accounts, health, OAuth connect/reconnect, refresh, disconnect | accounts |
| `/dashboard/billing` | Subscription, usage, plan/interval change, cancel/resume, checkout, payments | subscription, payments |
| `/dashboard/settings` | Settings hub: data export, priority-aware support | me, exports |
| `/dashboard/settings/profile` | Name, email, verification, logout | me |
| `/dashboard/settings/security` | Password change, sign out everywhere, account deletion | Supabase, `POST /v1/account/deletion` |
| `/auth/confirm` | Supabase email-link verification (signup, recovery) | Supabase |

## Checklist
- [x] Supabase clients, proxy, session helper, safe `next` redirect, QA bypass (dev only)
- [x] API client: auth header, all HTTP methods, `forbidden`/`not_found`/`payment_required`, domain `reason`
- [x] Typed contracts and services for every resource; reason → user-action error mapping
- [x] Auth forms migrated to Supabase; `/auth/confirm`; logout
- [x] Shell: navy sidebar (5 items only), top bar (title, account context, help, profile menu), mobile drawer
- [x] Every route, plus loading skeletons, error boundaries and not-found
- [x] Empty states (mascot only on connect / first automation / onboarding)
- [x] Mutations via server actions; pending, confirm-after-server, duplicate-submit guard, preserved input
- [x] QA contract server with scenarios; screenshots at 360/390/430/768/1024/1280/1440 (see phase-2-handoff.md §7)
- [x] tsc, lint and build; `phase-2-handoff.md`
