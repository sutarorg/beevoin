# Phase 3 handoff — Automation builder

Status: **frontend complete against the contract**. The real Beevo backend still has to implement these APIs. Until then the builder works only against the QA contract server (dev only, outside the repo).
Design rationale, Meta facts and the test plan are in `phase-3-plan.md`. This file is the reference for what was built.

## 1. Scope

One automation means: **one Instagram account → one selected eligible post → trigger (any comment, or keywords) → exactly one initial private reply** (text plus up to 3 links, in a single message).

Not built and not to be added here: public replies, general DMs, Stories, WhatsApp, AI, multiple or follow-up messages, broadcasts, CRM, teams, analytics.

**Reels** are selectable only when the backend reports `capabilities.reels` on the account **and** the media check says eligible. Reels stay off until Phase 5 verifies both the comment webhook and the full Private Reply flow end to end. The frontend never invents Reel media.

## 2. Routes

| Route | What it does |
|---|---|
| `/dashboard/automations/create[?step=…]` | Seven-step builder in create mode. `loadBuilderEnv()` loads accounts, plan, usage and the OAuth return (`?connect=`). |
| `/dashboard/automations/new` | Redirects to `/create`. |
| `/dashboard/automations/[id]` | Detail page: `DetailActions` (Edit, Pause with confirmation, Resume with revalidation, Delete with confirmation, Check configuration), `ReplyPreview`, delivery history. |
| `/dashboard/automations/[id]?edit=1[&step=…]` | The same builder in edit mode, loaded from the saved automation. Save goes to `[id]?saved=1`. |
| `/dashboard/automations/[id]/edit` | Redirects to `?edit=1`. |
| Delete | Goes to `/dashboard/automations?deleted=1`. The list re-fetches; there is no local-only removal. |

`?step=` wins over a step restored from storage. It is used by alerts such as "Choose another post", which goes to `?edit=1&step=content`.

## 3. Components (`src/components/automation-builder/`)

- **Shell and state:** `AutomationBuilder` (shell, reducer, autosave, validation scheduling, publish), `BuilderLoader`, `state.ts` (reducer, `draftKey`, storage), `types.ts`.
- **Progress:** `StepProgress`. Shows "Step X of 7" with labels and `aria-current="step"`. Keywords is shown as "not needed" for any-comment. Compact on mobile.
- **Steps:**
  1. `AccountStep`
  2. `MediaStep`
  3. `TriggerStep`
  4. `KeywordEditor`
  5. `ReplyComposer` + `ReplyPreview`
  6. `ReviewStep` + `IssueList`
  7. `PublishStep`
- **Edit-mode actions:** `DetailActions`.

## 4. Data models (source of truth: `src/lib/api/dashboard-contracts.ts`)

```ts
type AutomationStatus = "draft" | "active" | "paused";
type Trigger = { type: "any_comment" } | { type: "keyword"; keywords: string[] }; // keywords are canonical (beevo-keyword-v1)
interface PrivateReply { text: string; links: string[] }

interface AutomationDraft {            // builder state; sessionStorage "beevo:builder:create" — IDs and text only, no URLs/tokens
  name: string; accountId: string | null; mediaId: string | null;   // mediaId = stable Meta IG media id, never a URL
  triggerType: "any_comment" | "keyword" | null; keywords: string[]; reply: PrivateReply;
}
interface AutomationInput { name; accountId; mediaId; trigger: Trigger; reply: PrivateReply; publish: boolean; requestKey: string /* UUID, reused on retry */ }
interface AutomationUpdate extends AutomationInput { version: number }

interface MediaEligibility { mediaId; eligible: boolean; reason: MediaIneligibleReason | null; checkedAt; media: InstagramMedia | null }

type ValidationField = "name"|"account"|"media"|"trigger"|"keywords"|"reply_text"|"reply_links"|"plan"|"conflict";
interface ValidationIssue { field; code: ValidationCode; severity: "error"|"warning"; message; index? }
interface AutomationConflict { automationId; automationName; status; reason: "any_comment_overlap"|"keyword_overlap"; overlappingKeywords: string[] }
interface AutomationValidationResult { valid; intent: "draft"|"publish"; issues; conflicts; usage; plan; checkedAt }
interface AutomationPublishResult { automation: Automation; outcome: "published"|"updated"|"draft_saved"; replayed: boolean }
```

**`ValidationCode` values:**

- **Name:** `name_required`, `name_too_long`
- **Account:** `account_required`, `account_not_found`, `account_disconnected`, `permission_expired`, `permission_missing`, `not_professional_account`, `account_over_allowance`
- **Media:** `media_required`, `media_unavailable`, `media_unsupported`, `reels_not_supported`, `comments_disabled`
- **Trigger:** `trigger_required`
- **Keywords:** `keywords_required`, `keyword_empty`, `keyword_too_long`, `keyword_no_letters`, `keyword_duplicate`, `keywords_too_many`, `keyword_redundant` (warning)
- **Message and links:** `reply_text_required`, `reply_too_long`, `link_invalid`, `link_not_https`, `link_too_long`, `link_duplicate`, `links_too_many`
- **Plan:** `subscription_inactive`, `automation_limit_reached`, `reply_allowance_reached`
- **Server only:** `automation_conflict`, `meta_sending_unavailable`

## 5. APIs (all `Bearer` from the Supabase session, server-side only; success `{data}`, error `{message, code?, fieldErrors?, details?}`)

| Method and path | Request → response | Notes |
|---|---|---|
| `GET /v1/instagram/accounts` | → `InstagramAccount[]` | Step 1. Includes connection, permissions, token state and `capabilities.reels`. |
| `GET /v1/instagram/accounts/:id/media?cursor` | → `MediaPage` | Step 2. Each item has eligibility and a reason from the backend. |
| `GET /v1/instagram/accounts/:id/media/:mediaId` | → `MediaEligibility` | Fresh check when leaving step 2 and on Review. Deleted media gives `eligible:false`. |
| `POST /v1/automations/validate` | `{intent, automationId, input}` → `AutomationValidationResult` | **200 even when invalid.** Runs when Review opens, 700 ms after any change on Review, on Check again, before Resume, and on "Check configuration". |
| `POST /v1/automations` | `AutomationInput` → `AutomationPublishResult` | Idempotent per `requestKey` (a replay returns `replayed:true`). |
| `PUT /v1/automations/:id` | `AutomationUpdate` → `AutomationPublishResult` | 409 `version_conflict` when `version` is stale. |
| `GET /v1/automations/requests/:requestKey` | → `AutomationPublishResult` | **404 means that request never committed.** |
| `POST /v1/automations/:id/status` | `{status: "active"\|"paused", version}` → `Automation` | Resume re-validates everything. |
| `DELETE /v1/automations/:id` | → `null` | |
| `GET /v1/automations/:id`, `GET /v1/automations/:id/deliveries` | | Detail page and history. |

**Errors on create, update and resume:**

- 422 `automation_invalid` or 409 `automation_conflict`, with `details.validation: AutomationValidationResult`. The builder shows those issues and conflicts in place.
- 403 `meta_sending_unavailable` shows a specific alert with a link to Instagram accounts.
- 401 sends the user to sign in. Input is kept in sessionStorage.

**What the server must re-check atomically on every create, update or resume:**

- auth and ownership
- account connection, Professional type, permissions and token
- media existence, ownership, type, comments enabled and Reels capability
- trigger enum
- keywords (beevo-keyword-v1)
- message bytes and links
- subscription status, active-automation allowance and reply allowance
- conflicts
- Meta sending availability

## 6. Validation rules

- **Only Meta limit:** the composed message must be at most **1,000 UTF-8 bytes**.
  - The message is composed as trimmed text, a blank line, then one link per line (`composeReply` in `message.ts`).
  - The counter shows bytes.
- **Beevo product rules:**
  - Name: 1–80 characters.
  - Keywords: 1–20, each at most 40 code points.
  - Links: at most 3, `https:` only, each at most 500 characters, no duplicates.
- **Keywords (`beevo-keyword-v1`, in `keywords.ts`):**
  - Normalisation: NFKC; strip U+200B, U+2060 and U+FEFF (ZWJ and ZWNJ are kept); lowercase; collapse whitespace.
  - Each keyword needs at least one letter, number or emoji.
  - Matching is whole-phrase on word boundaries, where word characters are `\p{L}\p{M}\p{N}_` plus ZWJ/ZWNJ. No fuzzy or AI matching.
  - Redundancy is a warning only.
- **Trigger switch:** switching to any-comment removes all keyword errors from the blocking set. Keywords are kept in local state in case the user switches back, but they are not sent.
- **Conflicts are detected by the backend only:**
  - Same media, both active: `any_comment` with anything gives `any_comment_overlap`; keyword sets that share a canonical keyword give `keyword_overlap`.
  - Delivery is also de-duplicated by comment ID, so one comment never gets two replies.
- **Client checks** (`validateDraft`) use the same codes for instant feedback only. The server's result decides whether Publish is enabled.

## 7. Publish flow and outcomes

1. Step 7 can be opened only after a fresh, valid server check. It can also be opened when the **only** blocking errors are `field: "plan"`; then Publish is disabled with the reason and Save as draft stays available.
2. When the user clicks, every control is disabled, the label shows progress, and a single `requestKey` is reused for all retries of this attempt.
3. **Outcomes:**
   - **2xx:** success screen showing name, ID, account, confirmed status and "Confirmed by Beevo", with View details / Back to automations / Create another.
   - **422/409/403/401:** the error is shown inline, input is kept, and the user can retry.
   - **Timeout, network error or 5xx:** call `GET /requests/:key`.
     - Found: shown as confirmed, with "nothing was saved twice".
     - 404: "Nothing was saved" and safe to retry.
     - The lookup also fails: "We couldn’t confirm…", with Check again and no success shown.
4. The leave guard prompts only when there is unsaved input, or while a publish outcome is still unconfirmed. It never prompts after confirmed success.

## 8. Status transitions (all server-confirmed; local state never changes status alone)

| From | Action | To | Server checks |
|---|---|---|---|
| (new) | Save as draft | `draft` | draft intent (plan limit not required) |
| (new) | Publish | `active` | full |
| `draft` | Publish | `active` | full |
| `draft` | Save | `draft` | draft intent |
| `active` | Save changes | `active` | full (an active automation can never be saved invalid) |
| `active` | Pause (confirm) | `paused` | auth and version |
| `paused` | Resume / Save and resume | `active` | full |
| `paused` | Save changes | `paused` | draft intent |
| any | Delete (confirm, single submit) | (removed) | auth |

Every update sends `version`. When it gets `version_conflict`, the user is asked to reload; their input stays in the builder.

## 9. Builder behaviour

- **One reducer and sessionStorage autosave.** The draft survives back and forward navigation, recoverable errors and the OAuth round-trip (the return URL is allowlisted), and a "restored" notice appears with Start over.
- **Auto-name:**
  - When the name is empty, the builder suggests "Any comment on “caption…”" or "Keywords “a”, “b” on …".
  - The suggestion refreshes only while it is still the auto-suggested value (`isSuggestedName`). A name the user typed is never overwritten.
  - When the builder opens on Review with an empty name, the server check waits until the suggestion is filled in.
- **Issue actions:** each issue links to its step. Name issues get "Edit name", which focuses the field. Plan issues get "View plans". Conflicts get "Change trigger/keywords".
- **Focus:** the step heading gets focus on every step change, and there is a live region.

## 10. QA (not shipped)

`~/qa/contract-server/server.mjs` is on :4010 and lives outside the repo. `/qa-session` returns 404 unless the app runs under `next dev` with `BEEVO_QA_AUTH=1`. The temporary seed and probe pages were deleted from `public/`.

**Builder scenarios:**

| Scenario | Plan | What it sets up |
|---|---|---|
| `b_none` | Growth | No Instagram account |
| `b_expired` | Growth | The account's connection has expired |
| `b_limit` | Starter | Account limit reached, plus an account over the allowance |
| `b_nomedia` | Growth | No media |
| `b_ineligible` | Growth | Ineligible media |
| `b_fail` | Growth | Publish returns 403 `meta_sending_unavailable` |
| `b_timeout` | Growth | Publish commits, then answers after 12 s |
| `b_lost` | Growth | Publish returns 503 and nothing is committed |
| `b_unknown` | Growth | Publish returns 503 and the lookup also returns 503 |

The Phase 2 scenarios still apply: `active`, `starter`, `down` and others.

**Verified in the browser (with screenshots):**

- Full create flow: steps 1–7, publish, pause, resume, edit/save and delete.
- Account and media scenarios: `b_none`, `b_expired`, `b_limit`, `b_nomedia`, `b_ineligible` (first page).
- Publish error scenarios: `b_fail` (including skipping Keywords and the over-1,000-byte block), `b_timeout` (recovered success), `b_unknown` (auto-name, then "couldn’t confirm").
- `starter` plan limit: the exact limit is shown, Publish is disabled with the reason, and Save as draft works.
- 49-load overflow sweep across widths; visual checks at 360/390.

**Not yet verified in the browser** (covered by unit tests or the contract only; do these on the next QA pass):

- `b_lost` (404 lookup, then retry).
- Conflict display (`active` with media `qa_ig_1_m7`, or `m1` with keyword GUIDE).
- Duplicate keyword, invalid URL and empty message in the browser (the logic is unit-tested).
- 430/768/1024 screenshots of every step.
- The `down` scenario: a "Choose a plan" banner may appear next to "temporarily unavailable". Check the condition in `loadBuilderEnv`.

**Checks:** `npx tsc --noEmit` ✔ · `npx eslint src` ✔ · `npm test` 27/27 ✔ · `next build` ✔.

## 11. Launch blockers (in addition to Phase 1 and 2)

- Backend implementation of every API above, with atomic re-validation, idempotency by `requestKey`, and comment-ID de-duplication.
- Meta app review for `instagram_business_basic`, `instagram_business_manage_comments` and `instagram_business_manage_messages`.
- Reels end-to-end verification (Phase 5) before `capabilities.reels` is turned on.
