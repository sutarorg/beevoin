import type { Article } from "./types";

export const blogCategories = ["Strategy", "Safety", "Use cases"] as const;

export const posts: Article[] = [
  {
    slug: "why-the-first-private-reply-matters",
    title: "Why the first private reply matters more than you think",
    description:
      "Instagram allows one automated private reply per comment. That constraint is a good thing — if you design around it.",
    category: "Strategy",
    status: "published",
    publishedAt: "2026-11-26",
    author: "Beevo team",
    related: ["link-in-bio-vs-comment-to-dm", "/resources/writing-your-private-reply"],
    body: `When people first hear that Instagram allows only **one** private reply per comment, it can sound like a limitation. Why not a sequence of messages? Why not a follow-up a day later?

We think the one-message rule is one of the best things about comment-to-DM — for the people commenting, and for the accounts sending replies.

## The rule, briefly

Meta's documentation for private replies is direct: only one message can be sent to the commenter, it must be sent within 7 days of the comment, and further messages are possible only if the person responds. A comment is a request for one thing. It is not permission for an ongoing campaign.

## It protects the person who asked

Someone who types "GUIDE" under your post is asking for a guide. They are not asking for a newsletter, a sales sequence or three reminders. The one-reply rule means automation can't turn a simple request into a stream of messages they never agreed to.

That matters for trust. People are more willing to comment on your next post when your last reply was helpful and stopped there.

## It forces clarity

When you know there is only one message, you stop writing teasers. You stop writing "Reply YES to get the link." You write the message that actually delivers the thing you promised, with the link in it, in a few short lines.

That is usually a better message anyway. It respects the reader's time, and it works even if they never reply.

## It makes results easier to understand

With one message per comment, the outcome for each comment is simple: the reply was sent, skipped, or not sent — and there is a reason. You don't need to untangle which step of a sequence someone dropped off at. You can look at your delivery history and see what happened.

## What happens after the first reply

If the person replies, a normal conversation can begin in your Instagram inbox. That is where the human part of the relationship belongs: answering questions, giving recommendations, helping someone decide. Automation handles the repetitive first step so you have more time for the conversations that follow.

## Designing around the rule

A few practical habits make the single reply count:

- **Match the promise.** The reply should deliver exactly what your post offered.
- **Lead with the link.** Don't make people work for it.
- **Say why they are receiving it.** Especially important when the reply lands in Requests.
- **Invite, don't pressure.** A genuine question can start a conversation; fake urgency damages trust.

For a step-by-step approach, read our guide to [writing your one private reply](/resources/writing-your-private-reply).

## The bottom line

The one-reply rule keeps comment-to-DM honest. It turns automation into a fast, polite response to a specific request — which is exactly what it should be.`,
  },
  {
    slug: "link-in-bio-vs-comment-to-dm",
    title: "Link in bio vs. comment-to-DM: what changes for your audience",
    description:
      "Both send people to your link. Here is how the experience differs for the person who wants it, and when each approach makes sense.",
    category: "Strategy",
    status: "published",
    publishedAt: "2026-11-25",
    author: "Beevo team",
    related: ["why-the-first-private-reply-matters", "comment-to-dm-use-cases-india"],
    body: `"Link in bio" has been the standard way to share links on Instagram for years. Comment-to-DM is a different path to the same destination. Neither is always better, and the right choice depends on what your audience needs in the moment.

## What the journey looks like

**Link in bio:**

1. Someone sees your post and wants the thing you mentioned.
2. They tap through to your profile.
3. They find and tap the link in your bio.
4. If your bio links to a page of many links, they search for the right one.

**Comment-to-DM:**

1. Someone sees your post and comments the keyword you mentioned.
2. They receive a private reply with the specific link for that post.

The second journey has fewer steps, and the link they receive is specific to the post they were looking at. They can also find it later in their messages.

## Where comment-to-DM helps

- **Post-specific links.** When every post has a different resource — a recipe, a size chart, a worksheet — sending the exact link avoids a hunt through a link page.
- **Repeated questions.** If your comments fill up with "link?" and "price?", a private reply answers each person without you typing the same message over and over.
- **Timing.** People get the link while they are still interested, instead of when you next have time to reply manually.

## Where link in bio is still the better choice

- **Evergreen destinations.** Your shop, your main booking page or your website belongs in your bio. People should be able to find it without commenting.
- **People who prefer not to comment.** Not everyone wants their interest to be public. A bio link lets them act quietly.
- **Content without a specific offer.** If a post doesn't promise anything, there is nothing to send.

Most accounts use both: a bio link for the evergreen destination, and comment-to-DM for post-specific resources.

## Things to keep in mind

- **Requests folder.** If a commenter doesn't follow you, the private reply lands in their message Requests. Mentioning this in your caption ("check your requests!") helps.
- **One message only.** Instagram allows one private reply per comment, so the link has to be in that first message.
- **The 7-day window.** Private replies must be sent within 7 days of a comment. Comment-to-DM is for fresh posts, not your archive.
- **No guarantees.** Delivery depends on Instagram's platform, permissions and account eligibility. A good bio link is a useful fallback.

## A simple way to decide

Ask: *does this post promise something specific?* If yes, comment-to-DM gives people a direct path to exactly that. If no, keep your bio link working and let the content speak for itself.`,
  },
  {
    slug: "comment-to-dm-use-cases-india",
    title: "Comment-to-DM for small businesses in India: practical use cases",
    description:
      "From price enquiries to class timetables, here are realistic ways Indian creators and small businesses can use a single private reply well.",
    category: "Use cases",
    status: "published",
    publishedAt: "2026-11-24",
    author: "Beevo team",
    related: ["link-in-bio-vs-comment-to-dm", "/resources/choosing-comment-keywords"],
    body: `Instagram is a storefront, a classroom and a portfolio for many small businesses and creators in India. Comments are often the first sign that someone is interested. Here are practical ways to use one private reply well — and the limits to keep in mind.

These are illustrations of how the feature can be used, not results from Beevo customers.

## 1. "Price?" comments for product sellers

Home bakers, clothing labels and handmade-jewellery sellers often see the same comment again and again: "price?" or "PP" (price please). Posting prices publicly isn't always practical when they vary by size or customisation.

**How a private reply helps:** ask people to comment PRICE, and send a short reply with your price list link or catalogue. Keep it factual and current — if prices change, update the reply.

**Keyword ideas:** PRICE, SIZE, CATALOGUE.

## 2. Class timetables for teachers and coaches

Yoga teachers, dance studios, tutors and fitness coaches regularly answer "When are the batches?" and "How do I join?"

**How a private reply helps:** send the timetable and registration link to everyone who comments TIMINGS or JOIN. If you run offline classes, include the area or a maps link so people know whether the location suits them.

## 3. Study material for educators

Educators who share exam tips or explainers often promise notes, practice sheets or reading lists.

**How a private reply helps:** comment NOTES to receive the link. Because Instagram allows one private reply per comment, put the link directly in the message rather than asking people to reply first.

## 4. Menus and booking links for cafés and restaurants

A café announcing a new menu or a weekend event can invite people to comment MENU to receive the menu link or a reservation page.

**Remember:** keep the reply useful for people who don't follow you yet — their message lands in Requests, so mention which post they commented on.

## 5. Free resources from creators

Creators who share templates, presets, recipes or checklists are some of the most frequent comment-to-DM users. The key is to make sure the resource is genuinely available at the link and works on a phone.

## 6. Event and workshop details

For a workshop, webinar or pop-up, a private reply can deliver the registration link and essential details (date, time, venue or joining link). Avoid adding fake urgency; if seats are genuinely limited, say so plainly.

## Practical tips for Indian audiences

- **Write in the language your audience uses.** If your captions mix English and Hindi, Marathi or another language, your reply can too — just keep it clear.
- **Keep links mobile-friendly.** Many people will open your link on mobile data, so lightweight pages work best.
- **Be clear about payment.** If your link leads to a payment page, say so. Never ask for payment details inside a DM.
- **Plan for festivals and sales.** Busy periods bring more comments. Check your plan's monthly reply allowance before a big campaign.

## What a single private reply can't do

It can't hold a full sales conversation, send reminders, or follow up later. If someone replies with a question, answer them yourself in Instagram. Automation handles the repetitive first step; the relationship is still yours.`,
  },
  {
    slug: "connecting-tools-to-instagram-safely",
    title: "Connecting third-party tools to Instagram safely: what to check",
    description:
      "Before you connect any automation tool to Instagram, check how it signs in, what it asks for, and how you can disconnect it.",
    category: "Safety",
    status: "published",
    publishedAt: "2026-11-27",
    author: "Beevo team",
    related: ["why-the-first-private-reply-matters", "/resources/instagram-account-eligibility"],
    body: `Your Instagram account may be your shop, your portfolio or your income. Connecting any third-party tool to it deserves a few minutes of care. Here is a practical checklist you can apply to any automation service — including Beevo.

## 1. Does it ask for your password?

This is the most important question. Tools built on Instagram's official platform send you to **Instagram's or Meta's own authorisation screen**, where you approve specific permissions. The tool receives a limited access token from Meta — not your password.

If a service asks you to type your Instagram username and password into its own website or app, treat that as a serious warning sign. Instagram's Terms of Use prohibit accessing accounts or collecting information in automated ways without Instagram's permission, and password-based tools work outside the official platform.

**Beevo never asks for your Instagram password.**

## 2. What permissions does it request?

The authorisation screen lists what the tool can do. For comment-to-DM, a tool needs to read comments on your media and send private replies. Be cautious if a tool requests far more than its features need.

## 3. What does it promise?

Be sceptical of promises that Instagram's platform doesn't allow, such as:

- Messaging people who never contacted you or commented.
- Unlimited messages or follow-up sequences after a comment.
- Working with personal (non-professional) accounts.
- Guaranteed sales, follower growth or "zero risk".

Instagram's official private reply feature allows **one** message per comment, within 7 days. A tool claiming much more is either describing something else or working outside the rules.

## 4. Is it clear about data?

A trustworthy service tells you, in plain language:

- What information it reads (for example, comment text, the commenter's Instagram-scoped ID and username, and delivery results).
- Why it needs that information.
- How long it keeps it.
- How to request deletion.

Read the [Beevo Privacy Policy](/privacy-policy) for our approach.

## 5. Can you disconnect easily?

You should be able to disconnect a tool from inside the tool **and** from Instagram itself. In the Instagram app, connected apps and websites can be reviewed and removed from your account's security settings. Removing access stops the tool from acting on your account.

## 6. Does it show you what it did?

Automation should be transparent. Look for a delivery history that shows what was sent, what was skipped, and why. If something goes wrong, you should be able to see it.

## A quick checklist

| Question | Good sign |
|---|---|
| How do I sign in? | Instagram/Meta authorisation screen, no password |
| What permissions? | Only what its features need |
| What does it promise? | Matches Instagram's documented rules |
| Data handling? | Plain-language policy, deletion on request |
| Disconnecting? | Possible from the tool and from Instagram |
| Transparency? | Clear status and delivery history |

## If something feels wrong

Disconnect the tool from your Instagram settings, change your password if you ever shared it, and review your account's login activity. When in doubt, choose the tool that makes fewer promises and explains more.`,
  },
];
