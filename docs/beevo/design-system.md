# Beevo Design System — "Lumen Hive"

Version 1.0 · Phase 1 (public website) · Source of truth for tokens: `src/app/globals.css` (`@theme`).

## 1. Brand idea
**Comments take flight.** A small, precise bee-robot carries a public comment to a private reply. The system has three ingredients:
1. **Light**: a bright white canvas with soft lavender ambient light (never flat grey).
2. **Flight path**: a dashed violet curve (`<FlightPath>`), the signature motif. It always means cause → effect: comment → reply, step → step. Never decorative-only.
3. **Character**: the Beevo mascot, a brand illustration only. It never "talks" or answers messages, so it never implies AI chat.

Supporting micro-motif: the hexagon (cell) appears at very low contrast in dark sections and as list markers. Use it sparingly.

## 2. Colour

| Token | Hex | Use |
|---|---|---|
| `canvas` | `#FFFFFF` | Page background |
| `mist` | `#FBFAFF` | Subtle alternate surface |
| `lavender-50` | `#F6F3FF` | Ambient sections, image wells |
| `lavender-100` | `#EEE8FF` | Chips, hover fills |
| `lavender-200` | `#DDD2FF` | Decorative strokes, focus halos |
| `ink-950` | `#0E0B2B` | Headings, primary text (19.1:1 on white) |
| `ink-700` | `#4A4770` | Body text (8.7:1) |
| `ink-500` | `#615E85` | Secondary text, captions (6.1:1 white / 5.6:1 lavender-50) |
| `ink-300` | `#8C87B3` | Placeholder strokes and icons only, **not text** (3.4:1) |
| `violet-600` | `#6D4AFF` | Brand violet, icons, focus ring, links on white (5.2:1) |
| `violet-700` | `#5B36F2` | Primary button fill (white text 6.5:1), hover/pressed |
| `violet-800` | `#4A27D6` | Pressed |
| `magenta-600` | `#A82BC4` | Gradient end, rare accent text (5.5:1) |
| `honey-400` | `#FFC94A` | "Pollen" accent: small dots, mascot detail, the annual-saving chip (navy text 12.4:1) |
| `mint-500` | `#22C58B` | Success dot / icon |
| `mint-700` | `#0B7A55` | Success text on `mint-50` `#E7FAF2` (4.9:1) |
| `coral-600` | `#D93A5B` | Error text/border |
| `line` | `#E7E4F2` | Hairline borders |
| `line-strong` | `#D5D1E6` | Input borders |
| `disabled` | `#B9B6CC` | Disabled strokes (never for text that must be read) |
| `night-950` | `#0B0928` | Footer, closing CTA, dashboard sidebar |
| `night-900` | `#13103A` | Dark cards |
| `night-800` | `#1D1950` | Dark borders/hover |
| `night-200` | `#C9C3EA` | Body text on night (11.5:1) |

**Brand gradient** `--gradient-brand: linear-gradient(100deg, #6D4AFF 0%, #8B3FE6 50%, #C23BD4 100%)`. It's used only on: headline key words, the How-it-works section background (a deeper variant) and the closing CTA glow. **Never on body text, never on buttons by default.**

Ratio guideline per screen: ~80% white/lavender, ~12% navy, ~6% violet, ≤2% honey/mint.

## 3. Typography
- **Display:** Plus Jakarta Sans (variable, 600–800). Headings, prices, big numerals.
- **Text:** Inter (variable, 400–600). Body, UI, forms.
- Both are self-hosted via `next/font` (no runtime Google request), with `display: swap` and metric-adjusted fallbacks to avoid layout shift.

| Role | Size (mobile → desktop) | Weight | Line height | Tracking |
|---|---|---|---|---|
| Hero (`.t-hero`) | 40px → 64px (`clamp(2.5rem, 1.55rem + 3.4vw, 4rem)`) | 800 | 1.04 | −0.035em |
| Section H2 (`.t-h2`) | 30px → 44px | 760 | 1.08 | −0.03em |
| Page H1 (secondary pages) | 34px → 52px | 800 | 1.06 | −0.032em |
| H3 / card title | 18px → 20px | 700 | 1.3 | −0.015em |
| Lead | 16px → 18px | 400 | 1.6 | 0 |
| Body | 15px → 16px | 400 | 1.65 | 0 |
| Small / caption | 13px | 500 | 1.5 | 0 |
| Eyebrow / label | 12px | 600 | 1.2 | 0.08em, uppercase |
| Button | 15px | 600 | 1 | −0.005em |
| Long-form prose | 17px | 400 | 1.75 | 0, max 68ch |

Rule: at most three type sizes in one marketing section.

## 4. Space, grid, layout
- 4px base. The scale used: 4, 8, 12, 16, 20, 24, 32, 40, 48, 64, 80, 104.
- Container: `max-w-[1280px]` (default), `800px` (narrow), `1400px` (wide); gutters 20px (mobile) / 32px (≥640) / 40px (≥1280). Article/legal layouts: 1100px with a 220–230px side rail. Prose: 68ch.
- Section rhythm: 72px top/bottom mobile, 96–104px desktop. Compact desktop spacing gives the requested "90% zoom" feel **without** CSS scaling.
- 12-column mental grid on desktop. Hero split 6/6. Features 3 columns; tablet 2; mobile 1.

## 5. Shape and depth
- Radius: `--r-sm 10px` (inputs, small buttons), `--r-md 16px` (chips, small cards), `--r-lg 24px` (cards), `--r-xl 32px` (panels, app window), `full` (pills, primary buttons).
- Shadows (violet-tinted, never grey-black):
  - `shadow-soft`: `0 1px 2px rgb(14 11 43 / .05), 0 8px 24px -12px rgb(76 52 180 / .18)`
  - `shadow-float`: `0 2px 6px rgb(14 11 43 / .06), 0 24px 48px -20px rgb(76 52 180 / .35)` for floating UI cards
  - `shadow-window`: large app-window shadow for the dashboard showcase
- Borders: 1px `line`. Glass is used **only** on the sticky header (white 85% + blur), nowhere else.

## 6. Components
`Button` (primary · secondary · ghost · on-dark; sizes md/lg; ≥44px tall), `Eyebrow` (pill with honey dot), `SectionHeading`, `Container`, `FlightPath` (SVG), `CommentCard` / `ReplyCard` (hero), `DashboardShowcase`, `FeatureCard`, `StepCard`, `PricingCards` (+ billing toggle), `FaqList` (native `<details>`), `Prose` (markdown renderer with TOC), `Field` (label, hint, error, `aria-describedby`), `FormStatus` (live region), `Logo` (swappable slot), `Header` (dropdown + mobile dialog), `Footer`.

## 7. Iconography
Inline SVG, 1.75px stroke, 20/24px boxes, rounded caps and joins, `currentColor`. No icon fonts. Icons only where they aid scanning.

## 8. Illustration (3D)
- Style: glossy pearl-white + violet enamel, soft key light, magenta rim light, tiny honey accents. Isolated on a transparent background (cut out from a light lavender studio backdrop).
- Assets live in `public/images/*.png` (transparent masters). `next/image` serves AVIF/WebP at the right size.
- Never contains readable text, UI, logos or people. All UI is code.
- The mascot sits on a **CSS platform** (not baked in), so hover motion and shadow can respond.

| File | Use | Alt text |
|---|---|---|
| `mascot-hero.png` | Hero | "Beevo mascot, a small white and violet bee-inspired robot, hovering above a lit platform" |
| `mascot-send.png` | Closing CTA | "Beevo mascot launching a violet paper plane" |
| `feature-comment-to-dm.png` | Feature 1 | Decorative (`alt=""`; the card title carries the meaning) |
| `feature-keyword.png` | Feature 2 | Decorative |
| `feature-any-comment.png` | Feature 3 | Decorative |
| `feature-private-reply.png` | Feature 4 | Decorative |
| `feature-manage.png` | Feature 5 | Decorative |
| `feature-status.png` | Feature 6 | Decorative |
| ~~`step-connect.png`~~ | — | **Removed.** Its camera tile resembled Instagram's glyph. Step 1 now uses a code-built `ConnectCard` (generic account avatar, permission list, “No password shared”). The raw file remains only in `~/beevo-assets/` |
| `step-launch.png` | Step 3 | Decorative |

## 9. Motion
| Token | Value |
|---|---|
| `--ease-out` | `cubic-bezier(.22,1,.36,1)` |
| `--dur-fast` | 160ms (hover, press) |
| `--dur-base` | 420ms (reveal) |
| Hero entrance | 600–900ms staggered fade/translate on the visual and cards. **The H1 is not hidden** (protects LCP) |
| Mascot hover | 6s ease-in-out loop, 10px travel; shadow scales in sync |
| Flight path | Dash offset loop, 2.4s, linear |
| Section reveal | `IntersectionObserver` → 16px rise + fade, once. Content stays visible without JS |

Everything animates only `transform`/`opacity` (no layout shift). `prefers-reduced-motion: reduce` turns off all loops and reveals.

## 10. Voice
Short, factual, confident. Marketing blocks: headline ≤ 8 words, description ≤ 20 words. We say "private reply", "eligible post", "successful replies". We never say "guaranteed", "AI", "chatbot", "conversations inbox", "unlimited", "free trial".

## 11. Accessibility checklist
Skip link · one H1 per page · logical heading order · visible 2px violet focus ring with 2px offset · targets ≥ 44px for main controls · `aria-expanded`/`aria-controls` on disclosures · Escape closes menus · focus returns to the trigger · forms have labels, hints, inline errors and `aria-live` status · reduced motion respected · colour never the only signal (status chips have text).
