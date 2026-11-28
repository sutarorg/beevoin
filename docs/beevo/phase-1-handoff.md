# Beevo — Phase 1 Handoff

_Status: Phase 1 frontend complete. Updated 27 Nov 2026._

Companion docs: `research/phase-1-research.md` (research, creative directions, chosen direction "Lumen Hive") and `design-system.md` (tokens, type, components, voice, asset register).

---

## 1. Launch blockers (must be resolved before going live)

| # | Blocker | Where it shows | How to resolve |
|---|---|---|---|
| 1 | **Real logo missing.** The Drive link (`…/d/16LSSNzI76ptxiplNnwcSF0j8Ly3n2r/`) returns 404; the ID looks truncated. The site uses a plain text "Beevo" slot (no designed mark). | Header, footer, dashboard sidebar, auth pages | Put the black master + white variant in `public/brand/`, set `logo` in `src/lib/brand.ts`. `Logo.tsx` swaps automatically, keeping aspect ratio (never stretched or cropped). |
| 2 | **Temporary favicon.** `src/app/icon.tsx` draws a plain "B". | Browser tab | Replace it with an icon generated from the real mark (`app/icon.png` + `app/apple-icon.png`), then delete `icon.tsx`. |
| 3 | **Operator details missing:** legal entity name, registered address, GSTIN, grievance officer, support email, and jurisdiction for courts. | Every legal page shows a visible "Pre-launch notice". Privacy §Contact, Terms §14/§16. | Fill `site.legalEntityName`, `site.registeredAddress` and `site.supportEmail` in `src/lib/site.ts`, then edit the placeholders in `src/content/legal.ts`. **The notice disappears automatically once the first two are set.** |
| 4 | **Legal review.** The policies are drafted from the product's real behaviour, DPDP Act 2023 / Rules 2025 and Meta Platform Terms, but no lawyer has reviewed them. Beevo offers **no refunds** (owner decision, Phase 4); `/cancellation-policy` states that payments are non-refundable and explains cancellation, and `/refund-policy` 308-redirects there. That wording especially needs review against consumer-protection rules. | `/privacy-policy`, `/terms-of-service`, `/cancellation-policy`, `/acceptable-use-policy`, `/cookie-policy` | Lawyer review, including the no-refund cancellation wording. |
| 5 | **Backend not connected.** Every form posts to a typed contract and currently returns a truthful "Service not connected yet — nothing was sent or saved". | `/contact`, `/help`, `/login`, `/signup`, `/forgot-password`, `/reset-password` | Implement the endpoints in §4 and set `BEEVO_API_URL`. |
| 6 | **Product claims need verification** once the Meta integration exists. The hero indicators are worded as product requirements ("Official Instagram connection", "One private reply per matching comment", "Clear plan and usage limits"). Reels stay "after verification" everywhere. | Hero, FAQ, Features | After Meta App Review, confirm the permissions list in the FAQ and decide on Reels. |
| 7 | **Production URL.** Canonicals, OG and the sitemap use `NEXT_PUBLIC_SITE_URL` (defaults to `http://localhost:3000`). | All metadata | Set `NEXT_PUBLIC_SITE_URL=https://<domain>` at build time. |

---

## 2. What was built

**Stack:** Next.js 16.4.6 (App Router, Turbopack), React 19.3, TypeScript, Tailwind 4.3. Server Components by default; client components only for the header, pricing toggle, article filter and forms. Only one runtime dependency was added (`server-only`). shadcn/ui was not needed.

### Routes (all build without errors)

| Group | Routes |
|---|---|
| Home | `/` |
| Marketing | `/features`, `/how-it-works`, `/pricing` (full comparison table + billing FAQ), `/faq` (9 topic groups, 35 answers), `/about` |
| Content | `/resources` (5 published guides + 1 draft), `/resources/[slug]`, `/blog` (4 posts), `/blog/[slug]` |
| Support | `/contact`, `/help` |
| Legal | `/privacy-policy`, `/terms-of-service`, `/cancellation-policy` (`/refund-policy` redirects here), `/acceptable-use-policy`, `/cookie-policy` |
| Auth | `/login`, `/signup` (reads `?plan=&billing=`), `/forgot-password`, `/reset-password` (needs `?token=`) |
| Meta | `/sitemap.xml`, `/robots.txt`, `/opengraph-image`, `/icon`, 404 pages (root and marketing) |

### Content model
- `src/content/types.ts` holds the `Article` type: slug, title, description, category, `status: "published" | "draft"`, `publishedAt`/`updatedAt`, author, related links, and a Markdown body.
- **Drafts** are never listed, never in the sitemap and never built for production. In `next dev` they can be previewed with a "Draft preview" banner and `noindex`.
- The category filter on `/resources` and `/blog` is a real client-side filter over server-rendered HTML, so every article is still in the markup. There is no search, because none was implemented.
- `src/components/content/Markdown.tsx` is a small, dependency-free renderer for trusted first-party content: headings with anchor IDs, lists, tables, blockquotes and links. It never renders raw HTML.

### Single sources of truth
- **Prices and limits:** `src/content/pricing.ts`, used by the home, `/pricing`, FAQ answers, signup and the dashboard plan panel.
- **Nav and site facts:** `src/lib/site.ts`.
- **Features:** `src/content/features.ts`.
- **FAQ:** `src/content/faq.ts`.
- **Legal:** `src/content/legal.ts`.
- **Metadata:** `pageMetadata()` in `src/lib/seo.ts`, which sets the title, description, canonical, OG/Twitter and `ogImage`.

---

## 3. Truthfulness and compliance checks

- No testimonials, logos, ratings, user counts, revenue figures, customer names or photos.
- The dashboard showcase uses neutral placeholder bars instead of numbers.
- No "free trial" or free plan anywhere. CTAs say "Get Started". Annual pricing is described as "10× monthly / 2 months free", derived from config.
- Growth is emphasised visually only, with no "popular" label.
- No unsupported features are advertised. `/features` has an explicit "What Beevo doesn't do" panel.
- The delivery disclaimer (eligibility, permissions, API availability, reply rules) appears on Home and in Features, the FAQ and the Terms.
- No rate-limit number is quoted (it hasn't been verified against Meta).
- No fake urgency, scarcity or countdowns.
- **Images:** 10 AI images were generated (the budget is used up). `step-connect.png` was removed because its camera tile resembled Instagram's glyph. Step 1 is now the code-built `ConnectCard`. The Instagram-like camera icon was also removed from the dashboard and replaced with a generic account icon. No remaining asset or icon reproduces a third-party logo.
- The forms never simulate success. The success UI renders only when the backend returns `2xx` with data.

---

## 4. API contracts (`src/lib/api/*`)

- `types.ts` defines `ApiResult<T>` and `FormState`, with the error codes `validation | not_configured | unavailable | unauthorized | conflict | rate_limited | unknown`.
- `client.ts` is server-only `fetch`. It has a 10 s timeout and maps HTTP status codes to the error codes above. With no `BEEVO_API_URL`, it returns `not_configured`.
- `contracts.ts` defines the request and response types and paths.
- `services.ts` holds `supportApi` and `authApi`.
- `validation.ts` contains validators shared by the client (instant inline errors) and the server (authoritative checks).
- Server actions live in `src/app/actions/support.ts` and `src/app/actions/auth.ts`. The contact and help forms include a honeypot field.
- Passwords are never sent back to the client after an error.
- "Forgot password" shows the same message whether or not the account exists.
- Redirects are only followed for same-site relative paths.

| Endpoint (POST, JSON) | Request | 2xx `data` |
|---|---|---|
| `/v1/support/contact` | `{name, email, topic, message}` | `{reference}` |
| `/v1/support/requests` | `{name, email, category, subject, message, instagramUsername?}` | `{reference}` |
| `/v1/auth/login` | `{email, password}` | `{redirectTo}` (should set an httpOnly session cookie) |
| `/v1/auth/signup` | `{name, email, password, plan, billing, acceptedTermsAt}` | `{redirectTo}` (e.g. checkout) |
| `/v1/auth/password/forgot` | `{email}` | `null` |
| `/v1/auth/password/reset` | `{token, password}` | `null` |

Error bodies should look like `{message, fieldErrors?}`. The site maps 400/422 to `validation`, 401/403 to `unauthorized`, 409 to `conflict`, 429 to `rate_limited`, and 5xx to `unavailable`.

---

## 5. SEO

- Every route has a unique title and description and a canonical URL. A site-wide OG image (1200×630, generated from the mascot) is attached to every page.
- Structured data, all of it accurate:
  - Home: `WebSite` and `SoftwareApplication`, with INR offers from config and no ratings.
  - `/faq`: `FAQPage`.
  - Articles: `Article` / `BlogPosting`.
- Breadcrumb navigation is visible on articles.
- `noindex` applies to `/login`, `/forgot-password`, `/reset-password`, drafts and 404 pages. `robots.txt` allows crawling so bots can actually see those `noindex` tags. The sitemap lists 25 public URLs.

---

## 6. QA results

| Check | Result |
|---|---|
| `npx tsc --noEmit` | Pass |
| `npx eslint src` | Pass (0 errors, 0 warnings) |
| `next build` | Pass: 34 pages, 4 blog and 5 resource pages statically generated. `/signup` and `/reset-password` are dynamic because they read `searchParams`. |
| HTTP | All 23 page routes return 200. Unknown URLs and slugs return 404. |
| Forms | Client validation (inline errors, first invalid field focused, `aria-invalid`/`aria-describedby`) verified. A valid signup shows the "Service not connected yet" state. |
| Mobile menu | **Bug found and fixed:** the panel was invisible because `backdrop-filter` on `<header>` became its containing block. Verified it opens and closes on navigation. |

**Core Web Vitals:** lab measurements on the production build (`next start`, local, desktop Chromium, no throttling), using a temporary `PerformanceObserver` overlay that is only enabled when `NEXT_PUBLIC_VITALS_DEBUG=1` at build time.

| Page / view | LCP | CLS | INP (approx.) |
|---|---|---|---|
| Home, 1280px | 276 ms (hero mascot) | 0.000 after a full scroll | about 40 ms on the pricing toggle |
| Home, 360px (iframe) | 316 ms (text) | 0.000 | — |

These are lab numbers on a fast local machine. They are **not** field data and don't guarantee real-world results. After deploying, re-measure with PageSpeed Insights or CrUX on mobile with throttling. Expected risk: `mascot-hero.png` (852 KB master, served as AVIF/WebP by `next/image`) is the desktop LCP element.

**Screenshots reviewed (in the live browser):**
- **Home:** 360, 375, 390, 430, 768, 1024 and 1280px. Narrow widths were checked through an iframe harness, because the browser window is fixed at 1280px.
- **1440px:** not checked. The fixed 1280px window can't show it. The layout is capped at a 1280px container, so 1440 only adds side margin. Please check it manually.
- **Other routes at 1280px:** pricing, how-it-works, a resource article, signup.
- **Other routes at 390px:** pricing, mobile menu, resources, privacy policy, contact.
- **Not screenshotted:** `/features`, `/faq`, `/about`, `/blog/*`, `/help`, `/login`, `/forgot-password`, `/reset-password`, and the remaining legal pages. They share the verified layouts (PageHero, LegalPage, ArticleLayout, auth layout) and return 200 with no build or lint errors, but they should get a visual pass before launch.

**Fixes made during QA:**
- Narrow hero rebalanced: the mascot is no longer covered by the cards.
- Compact dashboard summaries on mobile.
- The hero pill no longer wraps below 400px.
- The "2 months free" badge no longer wraps.
- Article-card metadata wrapping fixed.
- Legal policy navigation turned into chips on mobile.
- Article header aligned with the body column.
- Self-link removed from `/pricing`.
- `og:image` was missing on pages that set their own `openGraph`. Fixed.

---

## 7. Decisions and notes

- **`cacheComponents` / partial prefetching: left off.** Every page is static or SSG and has no request-time data except signup and reset-password (`searchParams`). Turning it on would add Suspense requirements for no measurable gain today. Reconsider once the dashboard and auth exist.
- CSS Modules didn't apply under the current Turbopack setup, so the hero scene uses global `src/app/hero-scene.css` (`hs-*`) with container queries on `.hs-wrap`.
- Motion is limited to the hero entrance, mascot float, dashed connector flow and section reveals. All of it is disabled under `prefers-reduced-motion`.
- The QA-only `src/components/dev/VitalsOverlay.tsx` ships no UI unless `NEXT_PUBLIC_VITALS_DEBUG=1`.

## 8. Next steps (Phase 2)
1. Resolve blockers 1–7.
2. Build the backend and auth to the contracts in §4. Add payments (INR, taxes shown before payment) and the real dashboard.
3. Complete Meta App Review and verify the private-reply flow. Then decide on Reels and update the FAQ, Features and the draft guide `reels-support-status`.
4. Measure field Core Web Vitals after deploy, and do a visual pass on the routes listed as not screenshotted.
