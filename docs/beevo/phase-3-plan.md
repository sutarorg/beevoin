# Phase 3 — Automation builder: contract and validation plan

Written before implementation. Where this plan and the code differ, the shipped behaviour is recorded in `phase-3-handoff.md`.

## Official platform facts (Meta docs, read 27 Nov 2026)
- **Private Replies** (updated 30 Jun 2026):
  - Use `POST /<IG_ID>/messages` with `recipient.comment_id`.
  - **Only one message** per commenter, sent **within 7 days** of the comment. Follow-ups are allowed only if the person replies, within 24 h. Beevo never sends follow-ups.
  - The reply lands in **Inbox** if the person follows the account, otherwise in **Requests**. Meta notes that the private reply message includes a link to the commented post.
  - Permissions (Instagram Login): `instagram_business_basic`, `instagram_business_manage_comments`. Messages also need `instagram_business_manage_messages`.
  - Webhooks: `comments`, `live_comments`.
- **Send Messages** (updated 28 Sep 2026): *"Message text must be UTF-8 and be a 1000 bytes or less. Links must be valid formatted URLs."* That is the only message limit Beevo enforces from Meta. Every other limit below is a Beevo product rule.
- **Comment webhook** (updated 28 Oct 2026): carries the comment `id`, `from.id`, `from.username`, `text`, `media.id`, and `media.media_product_type` (`AD` / `FEED` / `STORY` / `REELS`).
- **IG Media** (updated 29 Oct 2026):
  - `media_type`: `IMAGE` / `VIDEO` / `CAROUSEL_ALBUM`. `media_product_type`: `AD` / `FEED` / `STORY` / `REELS`.
  - Other fields: `is_comment_enabled`, `permalink`, `timestamp`, `caption`, `thumbnail_url` (VIDEO only), `media_url` (optional).
  - The stable key is the media `id`. Thumbnail and media URLs are temporary CDN links and are never persisted as identity.

## Scope (supported only)
- One automation equals one account, one media item (a Post; Reels only when `capabilities.reels` is true), one trigger (`any_comment` | `keyword`) and one initial private reply (text plus up to 3 https links, sent as one text message).
- Out of scope: public replies, general DMs, Stories, Live, ads, WhatsApp, AI text, multiple messages, follow-ups, broadcasts, CRM, teams, analytics.

## Data contract (TypeScript source of truth: `src/lib/api/dashboard-contracts.ts`)
- `TriggerType = "any_comment" | "keyword"` (ANY_COMMENT / KEYWORD). These are strict enum values with no others.
- `Keyword` is a canonical string produced by `normalizeKeyword()`.
- `PrivateReplyConfig = { text: string; links: string[] }`. The wire message is `composeReply(text, links)`: the trimmed text, a blank line, then one link per line.
- `AutomationDraft` is the builder state: `{ name, accountId|null, mediaId|null, triggerType|null, keywords[], reply }`.
- `AutomationInput` is what the API receives: `{ name, accountId, mediaId, trigger, reply, publish, requestKey }`.
- `MediaEligibility = { mediaId, eligible, reason, checkedAt, media|null }`. It comes from `GET /v1/instagram/accounts/:id/media/:mediaId`.
- `AutomationValidationResult = { valid, intent, issues: ValidationIssue[], conflicts: AutomationConflict[], usage, plan, checkedAt }`.
- `AutomationPublishResult = { automation, outcome: "published"|"updated"|"draft_saved", replayed }`.
- `AutomationActivity` is a delivery event (the existing `DeliveryEvent`).

## Keyword algorithm `beevo-keyword-v1` (shared by the builder and the backend)
1. **Normalise** (applied to keywords *and* comments):
   - NFKC.
   - Remove U+200B, U+2060 and U+FEFF. ZWJ and ZWNJ are kept, because Indic scripts and emoji use them.
   - Locale-independent lowercase.
   - Collapse every whitespace run to one space, then trim.
2. **Keyword validity:**
   - At most 40 code points after normalisation.
   - Must contain at least one letter, number or emoji.
   - No duplicates (compared after normalisation).
   - 1–20 keywords per automation.
3. **Match:**
   - A comment matches when a normalised keyword occurs as a whole phrase.
   - When the keyword starts with a word character, the character before the match must not be a word character. The same applies at the end.
   - Word characters are `\p{L}`, `\p{M}`, `\p{N}`, `_`, ZWJ and ZWNJ.
   - No fuzzy, stemming, plural or AI matching. "guide" matches "Guide please!" but not "guided".
4. **Redundancy:** a keyword that already contains another of the automation's keywords as a whole phrase is redundant. This is a warning only.

## Validation layers
1. **Instant (builder):** `validateDraft()` in `src/lib/automation/validate.ts` returns `ValidationIssue[]` per step, using the same codes as the backend. It's used to gate *Continue* and to show inline errors.
2. **Server pre-check:** `POST /v1/automations/validate` runs on entering Review, on *Check again*, before Resume, and in the detail page's *Check configuration*. It covers ownership, account state and permissions, media existence and capability, plan, allowances, conflicts, and Meta sending eligibility.
3. **Authoritative:** create, update or resume must re-run every check atomically. Failures return 422 `automation_invalid` or 409 `automation_conflict`, with `details.validation` set to an `AutomationValidationResult`.

## Conflict rule (backend-only; the frontend just displays it)
Two automations on the **same media** may not both be `active` if one comment could match both. The conflict rules are:
- Either automation is `any_comment` → `any_comment_overlap`.
- Both are `keyword`, and some keyword of one matches some keyword of the other as a whole phrase (in either direction) → `keyword_overlap`, listing the overlapping keywords.

Delivery is also de-duplicated by comment id, so one comment never gets two replies.

## Publish reliability
- The builder creates a `requestKey` (UUID) once per publish attempt and reuses it on retries. The backend makes create and update idempotent per key.
- On timeout, network error or a 5xx, the builder calls `GET /v1/automations/requests/:requestKey`. A found result means the publish is confirmed. A 404 means it wasn't published, and the user can try again with the same key. Any other result means "We couldn't confirm yet", with *Check again*. The builder never shows success without a server record.

## Steps and gating
| # | Step | Gate to continue |
|---|---|---|
| 1 | Account | A connected, eligible account with granted permissions and within the plan allowance |
| 2 | Content | Eligible media; re-checked with the server on *Continue* (catches deletion) |
| 3 | Trigger | One of the two types chosen |
| 4 | Keywords | Keyword trigger only: 1–20 valid, unique keywords; skipped for any-comment |
| 5 | Private reply | Text required; at most 1,000 UTF-8 bytes including links; links valid https |
| 6 | Review | Name 1–80; server validation has no errors |
| 7 | Publish | Server confirms (publish, save draft, or update) |

State is held in one reducer and autosaved to `sessionStorage` (IDs and text only), so input survives Back and Next, reloads, recoverable errors and the Instagram OAuth round trip. A dirty edit warns before the user leaves.

## Test plan
- **Unit (`npm test`):** normalisation, matching (case, Unicode, Hindi, emoji, boundaries, phrases), keyword validation, links, byte counting, draft validation per step, and step gating.
- **Contract server scenarios:** no account, expired account, account limit, no media, ineligible media, Reels disabled and enabled, conflict, plan limit, no plan, publish timeout, API down.
- **Screenshots** of each step and state at 360, 390, 430, 768, 1024, 1280 and 1440.
