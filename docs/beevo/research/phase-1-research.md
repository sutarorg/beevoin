# Beevo — Phase 1 Research

_Prepared before implementation. Last updated: 27 Nov 2026._

This document separates **verified facts** (with sources) from **design assumptions** (our reasoning, to be validated with real users). Nothing here is a customer finding — Beevo has not yet run interviews or usability tests. Where we say "assumption", treat it as a hypothesis.

---

## 1. Platform facts (verified)

Source of truth: Meta, *Send a Private Reply to a Commenter* (Instagram Platform docs, updated 30 Jun 2026) — https://developers.facebook.com/docs/instagram-platform/private-replies/

| Fact | Detail | Status |
|---|---|---|
| What the API does | Lets an app send a private reply to a person who commented on the app user's Instagram **professional** post, reel, story, Live or ad post. | Verified (Meta) |
| One message | "Only one message can be sent to the commenter." | Verified (Meta) |
| Time window | Within **7 days** of the comment's creation (Live: only during the broadcast). | Verified (Meta) |
| Follow-ups | Only if the recipient responds, and within 24 hours of that response. | Verified (Meta) |
| Where it lands | Recipient's **Inbox** if they follow the account, otherwise **Requests**. | Verified (Meta) |
| Context link | "The private reply message includes a link to the commented post." | Verified (Meta) |
| Permissions (Instagram Login) | `instagram_business_basic`, `instagram_business_manage_comments`; webhooks `comments`. | Verified (Meta) |
| Permissions (Facebook Login) | `instagram_basic`, `instagram_manage_comments`, `pages_read_engagement` (+ `instagram_manage_messages` for private replies in the unified flow). Needs a Facebook Page. | Verified (Meta) |
| Trigger mechanism | A `comments` webhook gives the commenter's Instagram-scoped ID and username, comment ID, media ID and comment text. | Verified (Meta) |
| Payload | Reference request shows a `message.text` body. Links travel inside text. | Verified (Meta) |

**Secondary sources** (vendors, not authoritative; used only to see how the market explains these rules): Blotato [1], ReplyRep [2], BuzzWire [4], WabaCRM [5], Planoly [7]. They agree with Meta's page, and several say Meta publishes a per-account hourly rate limit for private replies. **We have not verified the exact rate-limit figure against Meta's overview page, so the site does not quote a number.**

[1] https://www.blotato.com/blog/instagram-messaging-api · [2] https://replyrep.io/guides/instagram-private-replies · [4] https://buzzwire.io/blog/how-instagram-dm-automation-works · [5] https://wabacrm.com/instagram-comment-to-dm-automation · [7] https://www.planoly.com/blog/is-comment-to-dm-allowed-on-instagram

### Implications for Beevo copy
- Say "**one** initial private reply per matching comment". Never "conversations", "sequences" or "follow-ups".
- Never promise delivery. A reply can fail (expired 7-day window, permission revoked, account ineligible, API outage, recipient restrictions).
- Explain that a reply may land in **Requests** for non-followers. This is a common surprise.
- Reels: Meta documents reels as supported, but the brief says **Reels are enabled only after Beevo verifies the full flow**. The public site says "eligible Instagram posts" and explains Reels status in the FAQ.
- Personal accounts can't use the API. Copy says "professional account (Business or Creator)".

---

## 2. Audience research

### 2.1 Who and why (desk research, not interviews)
The secondary sources above, plus creator-focused guides (CreatorFlow, Influish, Communipass, BooSend — https://creatorflow.so/blog/instagram-dm-automation-course-creators/, https://influish.com/blog/instagram-comment-keyword-auto-dm-how-to-send-direct-dm, https://communipass.com/blog/auto-dm-instagram-coaches-paid-challenge-enrollment/), describe the same core jobs:

| Segment | Typical "Comment WORD" use | Job to be done |
|---|---|---|
| Creators / influencers | GUIDE, LINK, PRESET | Deliver a promised resource without "link in bio" friction |
| Coaches | APPLY, CALL, PLAN | Send booking or programme details at the moment of interest |
| Educators | NOTES, COURSE, PDF | Send study material or course pages |
| Small businesses (D2C, local) | PRICE, MENU, SIZE | Answer repeated "price?" comments privately |
| Product brands | SHOP, CODE | Send product links from launch posts |
| Social media managers | — | Run this reliably across several client accounts |

Pain points that come up again and again across sources (secondary, **unverified with Beevo users**):
1. **Manual repetition.** Dozens or hundreds of identical "send me the link" requests.
2. **Speed.** Interest fades if the reply comes hours later.
3. **Viral spikes.** Volume beyond what one person can answer by hand.
4. **Fear of bans.** Creators confuse password-based bots (risky, against Instagram's Terms) with official-API tools. Every safety guide gives the same test: *does it ask for your password, or send you to Meta's login?* (inro.social — https://www.inro.social/blog/is-instagram-automation-safe; Post Pilots; WilloSend).
5. **Confusing limits.** Vendors quote different "DMs per hour" numbers. Some are tool-side pacing, not Meta rules (CreatorFlow notes this explicitly).

> Note: some vendor articles cite statistics such as "0.4% ban risk" or "85–90% DM open rate" without methodology. **We do not repeat these figures anywhere on the site.**

### 2.2 Setup concerns (assumptions, informed by the above)
- "Is my account eligible?" → A plain eligibility checklist before signup (FAQ, Resources).
- "Do I need a Facebook Page?" → Depends on Meta's login method. Say so honestly.
- "What happens with old comments?" → Only comments within Meta's 7-day window can receive a reply.
- "Will people think it's spam?" → Guidance on writing the one reply (Resources article).

### 2.3 Privacy and trust concerns (assumptions)
- No password sharing → Beevo connects via Meta's authorisation screen. **Requirement until the integration is built and approved; phrased as such in internal docs.**
- What data Beevo reads → Comment text, commenter's Instagram-scoped ID/username, media IDs, delivery results. Shown in the Privacy Policy.
- Disconnect → Users can disconnect in Beevo and revoke access in Instagram settings.
- India's DPDP Act 2023 and DPDP Rules 2025 (notified Nov 2025, phased compliance over 18 months; PIB release https://www.pib.gov.in/PressReleasePage.aspx?PRID=2190655): plain itemised notice, purpose limitation, security safeguards, breach notification, a published contact for data queries, and rights to access, correct and erase within set timelines. The privacy policy is structured around these. **It needs legal review; we do not claim compliance certification.**

### 2.4 Purchase objections (assumptions)
| Objection | How the site answers it |
|---|---|
| "No free trial — what if it doesn't fit?" | Exact limits, a full FAQ, a clear cancellation explanation, and a Starter entry price (₹299). No fake trial. |
| "What counts toward my limit?" | Only **successful** private replies count. Explained on the pricing page and in the FAQ. |
| "Hidden charges?" | Prices in INR. Taxes shown before payment (checkout requirement, logged as a blocker until billing exists). |
| "Is it safe?" | Official API connection requirement, no passwords, one reply per comment, transparent delivery history. |
| "Will it make me money?" | No promises. Beevo sends one reply; results depend on your content and offer. |

---

## 3. Design and UX principles applied

### Visual design (NN/g — Principles of Visual Design, https://www.nngroup.com/articles/principles-visual-design/)
- **Scale and hierarchy:** One dominant element per section (hero headline + mascot scene; dashboard window; plan cards). No more than three type sizes per section.
- **Balance:** The hero uses asymmetric balance: heavy text mass left, illustrated mass right, both anchored to a shared baseline.
- **Contrast:** Midnight-navy text on white (≈17:1). Violet is reserved for actions and key words.
- **Gestalt:** Proximity groups each comment with its reply. A continuous "flight path" line connects cause → effect (comment → reply; step 1 → 2 → 3). Common region (cards) is used sparingly.

### Usability (Nielsen's 10 heuristics, https://www.nngroup.com/articles/ten-usability-heuristics/)
- *Visibility of system status:* Form submit states and truthful "service not connected yet" responses.
- *Match with the real world:* Instagram's own terms (professional account, comment, Requests folder).
- *Error prevention:* Inline validation, a password rule shown before typing, and a reset page that detects a missing token.
- *Recognition over recall:* Plan limits repeated next to every price. The FAQ is grouped by topic.
- *Aesthetic and minimalist design:* Short marketing copy (per the brief). Long-form content only where users need it.
- *Help users recover from errors:* Field-level messages say what to fix.

### Accessibility (WCAG 2.2 AA, https://www.w3.org/TR/WCAG22/)
- 1.4.3 contrast ≥ 4.5:1 for text. Body text tokens were checked (see design system).
- 2.4.7 / 2.4.11 visible focus that the sticky header doesn't hide (`scroll-margin-top`).
- 2.5.8 target size ≥ 24×24 CSS px. We use ≥ 40px for primary controls.
- 2.1.1 keyboard: nav dropdown, mobile menu, pricing toggle and forms all work by keyboard.
- 2.3.3 / reduced motion: every animation is disabled under `prefers-reduced-motion`.
- 3.3.1 / 3.3.3 error identification and suggestions on forms. 3.3.8 accessible authentication: paste allowed, no cognitive tests.

### Performance (web.dev Core Web Vitals thresholds, https://web.dev/articles/defining-core-web-vitals-thresholds)
"Good" is LCP ≤ 2.5 s, INP ≤ 200 ms and CLS ≤ 0.1, measured at the 75th percentile. Our tactics: server components by default, self-hosted fonts via `next/font`, `next/image` AVIF/WebP with explicit sizes, CSS-only motion, and no third-party scripts.

### SEO (Google SEO Starter Guide, https://developers.google.com/search/docs/fundamentals/seo-starter-guide)
Descriptive unique titles and descriptions, canonical URLs, a sitemap, robots, people-first content, descriptive link text and alt text. Structured data only where it's accurate (Organization without fake address; Article for posts; FAQPage markup is used only as a content structure — Google limits FAQ rich results to authoritative sites, so we expect no rich result). No ranking guarantees.

### Conversion and ethics
- One primary action per view (**Get Started**). The secondary action explains (See How It Works).
- Risk reduction through **information**, not pressure: exact limits, what counts, how cancellation works.
- Pricing: annual = exactly 10× monthly. Stated as "pay for 10 months, get 12" (a true calculation, not a fake discount).
- The Growth plan's visual emphasis is a layout choice and carries no "Most popular" label (we have no data).
- Banned patterns: fake urgency, countdowns, fake scarcity, fake reviews, logo walls, invented stats, pre-ticked consent boxes, confirmshaming.

---

## 4. Creative exploration — three directions

### A. "Lumen Hive" (bright, soft-lit, character-led)
White canvas, lavender ambient light, midnight-navy type, violet actions, sparing magenta gradient on key words, a warm-yellow "pollen" accent, and a glossy 3D bee-robot mascot on a lit platform. Signature motif: **the flight path**, a dashed violet curve that carries a comment to a private reply. It reappears as connectors between steps and as subtle section transitions. Type: Plus Jakarta Sans (display) + Inter (text).

### B. "Signal Editorial" (typographic, restrained)
Warm off-white paper, near-black type, a large editorial serif headline (e.g., Fraunces) with a mono sub-system. Diagrams drawn as thin line art. Almost no imagery; one violet accent. Feels like a design-literate publication.

### C. "Night Garden" (dark, luminous)
Dark-first: deep indigo backgrounds, neon violet and magenta glows, glass UI panels, the mascot as a light source in a dark scene. Dramatic and app-like.

### Evaluation (1 = weak, 5 = strong)

| Criterion | A. Lumen Hive | B. Signal Editorial | C. Night Garden |
|---|---|---|---|
| Memorability | 5 (mascot + flight path) | 3 | 4 |
| Brand fit (friendly, confident, India creator market) | 5 | 3 (feels "agency") | 3 (feels "gaming/AI") |
| Product clarity | 5 (comment → reply shown literally) | 4 | 3 (glow hurts readability) |
| Conversion potential | 5 | 3 | 3 |
| Visual originality | 4 | 4 | 3 (common dark-SaaS trope) |
| Mobile execution | 4 | 5 | 3 |
| Accessibility | 5 (high contrast on white) | 5 | 3 (contrast risks with glows) |
| Technical feasibility | 4 (needs image pipeline) | 5 | 4 |
| Suitability for full SaaS app (dashboard later) | 5 (light UI + dark sidebar) | 3 | 3 |
| **Total** | **42** | **35** | **29** |

**Selected: A — Lumen Hive.** We also borrowed B's discipline (strict type scale, generous whitespace, few colours per section) to keep A from becoming "cartoony". Risk with A is decoration overpowering content. Mitigation: every floating object must explain product behaviour (comment, keyword, reply, status). No random icons.

---

## 5. Open questions for real research (post-launch)
1. Usability test the hero: can people explain what Beevo does after 5 seconds? (5-second test, n ≥ 5 per segment.)
2. Does "successful private reply" make sense to buyers, or do they need examples?
3. Which segment converts best? This decides future audience pages.
4. Is the lack of a free trial a major blocker? Measure pricing → signup drop-off once analytics with consent exist.
