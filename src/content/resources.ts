import type { Article } from "./types";

export const resourceCategories = ["Getting started", "Setup", "Writing replies", "Troubleshooting"] as const;

export const resources: Article[] = [
  {
    slug: "how-comment-to-dm-works",
    title: "How Instagram comment-to-DM automation works",
    description:
      "A plain-language walkthrough of what happens between someone commenting on your post and receiving your private reply, including Meta's rules.",
    category: "Getting started",
    status: "published",
    publishedAt: "2026-11-24",
    author: "Beevo team",
    related: ["instagram-account-eligibility", "understanding-delivery-status", "writing-your-private-reply"],
    body: `Comment-to-DM automation sounds technical, but the idea is simple: when someone comments on your Instagram post, they receive a private message from your account without you typing it by hand. This guide explains each step, what Instagram allows, and where the limits are, so you know exactly what to expect before you set anything up.

## The short version

1. You choose a post and write one private reply.
2. You decide which comments should trigger it — every comment, or only comments containing your keywords.
3. When a matching comment arrives, Instagram notifies Beevo.
4. Beevo sends your reply to that person once, using Instagram's official **private reply** feature.
5. You can see what happened to each matching comment in your delivery history.

## What a "private reply" actually is

Instagram lets professional accounts respond to a comment with a private message instead of a public reply. Meta calls this a **private reply**. It is a specific feature of Instagram's official platform, separate from ordinary direct messages, and it comes with clear rules set by Meta:

- **One message per comment.** Meta's documentation says only one message can be sent to the commenter in response to a comment.
- **A 7-day window.** The reply must be sent within 7 days of the comment being posted.
- **Further messages need the person to respond.** If they reply to you, the conversation can continue — but that continuation happens in your Instagram inbox, not through Beevo.

Beevo is designed around these rules. It sends the **one initial private reply** and nothing more. It does not send follow-ups, sequences or broadcasts.

## Where the reply appears for the commenter

This surprises many people: where your message lands depends on whether the commenter follows you.

- If they **follow** your account, the reply appears in their main Inbox.
- If they **don't follow** you, it appears in their message **Requests** folder.

Instagram also attaches a link to the post they commented on, so the context is clear. If your post invites non-followers to comment (for example, a Reel that reaches new audiences once Beevo supports Reels), it is worth telling people to check their Requests.

## How Beevo decides whether to reply

Every time a new comment arrives on a post with an active automation, Beevo checks a few things before sending:

- **Is the automation published?** Paused and draft automations never send.
- **Does the comment match the trigger?** With a keyword trigger, the comment must contain at least one of your keywords as a whole word or phrase (matching ignores upper and lower case). With an any-comment trigger, every eligible comment matches.
- **Has this comment already received a private reply?** If so, Beevo skips it. A comment can only ever get one.
- **Is the comment from your own account?** Your own comments are skipped.
- **Is there allowance left on your plan?** Plans include a number of successful private replies per billing month. When the allowance is used up, Beevo stops sending new replies until it resets or you change plan.

If all checks pass, Beevo asks Instagram to deliver the reply and records the result.

## Why some replies are not delivered

Beevo can request a private reply, but Instagram decides whether to accept it. A reply may not be delivered when:

- The 7-day window has passed (for example, the comment was made before your automation was published and is now too old).
- Your Instagram account's permissions for Beevo were removed or expired.
- Your account is no longer eligible (for example, it was switched back to a personal account).
- Instagram's platform is temporarily unavailable or rate-limiting requests.
- The commenter's own settings or account status prevent the message.

Each of these outcomes is recorded in your delivery history with the reason we received, so you are never guessing. Only replies Instagram accepts count toward your plan's allowance.

## What you need to get started

- An Instagram **professional account** (Business or Creator). Personal accounts can't use Instagram's messaging features for apps.
- Permission to connect it — you approve Beevo on Instagram's own authorisation screen. Beevo never asks for your Instagram password.
- At least one eligible post you want to automate.

Read [Is your Instagram account eligible?](/resources/instagram-account-eligibility) for the full checklist.

## What comment-to-DM is not

It helps to be clear about what this kind of automation doesn't do. Beevo does not reply publicly to comments, message people who haven't commented, run a chatbot, write messages with AI, or track sales. It does one job — a timely, private, one-time reply to people who asked for it — and it shows you honestly whether each reply was delivered.

## Next steps

- [Write a private reply people are glad to receive](/resources/writing-your-private-reply)
- [Choose keywords that match the right comments](/resources/choosing-comment-keywords)
- [Understand delivery statuses](/resources/understanding-delivery-status)`,
  },
  {
    slug: "instagram-account-eligibility",
    title: "Is your Instagram account eligible? A setup checklist",
    description:
      "Check that your Instagram account, posts and permissions are ready for comment-to-DM automation before you connect Beevo.",
    category: "Setup",
    status: "published",
    publishedAt: "2026-11-24",
    author: "Beevo team",
    related: ["how-comment-to-dm-works", "understanding-delivery-status"],
    body: `Before you connect Instagram to Beevo, it is worth spending two minutes on this checklist. Most setup problems come from one of the items below, and all of them are quick to fix.

## 1. You have a professional account

Instagram's messaging features for third-party apps work only with **professional accounts** — either a **Business** account or a **Creator** account. Personal accounts are not supported by Instagram's platform, so no legitimate tool can automate replies for them.

**How to check:** open your profile in the Instagram app. Professional accounts show a professional dashboard and access to account insights. If you don't see these, you can switch in your account settings under the account type options. Switching is free, and Instagram explains any changes on screen before you confirm.

> Be cautious of any service that offers comment-to-DM automation for personal accounts or asks for your password. Those approaches work outside Instagram's official platform and can put your account at risk.

## 2. You can approve permissions yourself

When you connect, Instagram shows an authorisation screen listing the permissions Beevo requests — for example, reading comments on your media and sending private replies. You approve them on Instagram's own screen. **Beevo never sees or stores your Instagram password.**

Make sure you can sign in to the Instagram account you want to connect, including any two-factor authentication.

## 3. You know whether a Facebook Page is needed

Meta offers more than one way for apps to connect to Instagram. Some connection methods work directly with an Instagram professional account; others require the Instagram account to be linked to a Facebook Page. The connection screen will tell you what is needed. If a Page is required and you don't have one linked, Instagram guides you through linking it.

## 4. Message access is turned on

Instagram includes a setting that controls whether connected tools can access your messages. If this is switched off, private replies can fail. You can find it in the Instagram app's message settings under connected tools. If Beevo reports a permissions problem after you connect, this setting is the first thing to check.

## 5. Your posts are eligible

Beevo currently supports **feed posts** on your connected professional account.

- **Posts:** supported.
- **Reels:** Meta's platform supports private replies on reels, but Beevo will enable Reels only after we have verified the complete flow end to end. Until then, you won't be able to select Reels.
- **Stories, Live and ads:** not supported by Beevo.

You can only automate posts that belong to the account you connected.

## 6. Timing makes sense

Instagram allows a private reply only **within 7 days** of a comment. If you publish an automation on a post that has been live for weeks, older comments are outside that window and won't receive a reply. For the best results, publish your automation before or right after you share the post.

## 7. Your plan has room

Each Beevo plan sets three limits:

- How many Instagram accounts you can connect.
- How many automations can be active at once.
- How many successful private replies you can send per billing month.

See [Pricing](/pricing) for the exact numbers. Paused and draft automations don't count toward the active-automation limit.

## Quick checklist

| Check | Ready? |
|---|---|
| Account is Business or Creator | Required |
| You can sign in and approve permissions | Required |
| Facebook Page linked (only if the connection screen asks) | Sometimes |
| Message access for connected tools is on | Required |
| The post is a feed post on the connected account | Required |
| Comments you expect to answer are less than 7 days old | Required |

When everything is ready, see [How Beevo works](/how-it-works) for the setup steps.`,
  },
  {
    slug: "writing-your-private-reply",
    title: "Writing your one private reply: a practical guide",
    description:
      "Instagram allows one private reply per comment. Here is how to write a message that delivers what you promised and reads well in Requests.",
    category: "Writing replies",
    status: "published",
    publishedAt: "2026-11-25",
    author: "Beevo team",
    related: ["choosing-comment-keywords", "how-comment-to-dm-works"],
    body: `With comment-to-DM, you get exactly **one** message per comment. Instagram's rules don't allow a second automated message unless the person replies. That makes the first message important: it has to be clear, useful and complete on its own.

## Start with the promise in your post

Most comment-to-DM posts include a call to action such as "Comment GUIDE and I'll send it to you". Your private reply is the moment you keep that promise. Before writing anything, answer one question: **what exactly did I say they would receive?**

If you promised a guide, the reply should contain the guide's link. If you promised prices, include the prices or a link to them. People notice when a message doesn't match what was offered.

## Put the link in the first message

Because there may be no second message, don't spend your one reply on a teaser like "Reply YES and I'll send the link." If the person never replies, they never get what they asked for. Include the link directly.

**Instead of:**
"Hey! Thanks for commenting 😊 Want the guide? Reply YES!"

**Write:**
"Thanks for asking! Here's the free meal-prep guide: yourwebsite.com/meal-prep — any questions, just reply here."

## Say where the message came from

If the commenter doesn't follow you, your reply lands in their **Requests** folder, next to messages from strangers. A short reference to their comment ("You asked for this under my post") makes it clear why they are receiving it. Instagram also attaches a link to the post they commented on, which helps.

## Keep it short and scannable

People read these on their phones, often in a hurry. Aim for two to four short lines:

1. A quick thank-you or acknowledgement.
2. The thing you promised, with the link.
3. Optional: one simple next step, such as "Reply if you'd like a recommendation."

Avoid long paragraphs, walls of emoji or several links competing for attention.

## Invite a reply — honestly

If the person replies, you can continue the conversation yourself in the Instagram app. An easy, genuine question can help: "Which recipe are you trying first?" Don't pressure people, and don't invent urgency ("only 2 spots left!") unless it is true.

## Write for everyone who might match

With an **any-comment** trigger, every eligible comment receives the same reply — including comments like "Love this!" from people who didn't ask for anything. Write a message that still makes sense for them, or use a keyword trigger instead.

## Check your links

- Use full, working links. Test them on your phone before publishing.
- Make sure the destination page loads quickly on mobile.
- Avoid links that look suspicious (long chains of redirects or unfamiliar shorteners). People are more likely to trust a link that clearly belongs to you.

## Follow the rules people expect

- **Deliver what you promised.** Meta's policies treat misleading or broken promises as spam.
- **Don't collect sensitive information** in your reply, such as passwords or payment details.
- **Respect "no".** If someone replies asking you to stop, don't keep messaging them.

## A simple template

> Thanks for commenting! Here's the [thing you promised]: [your link]. You asked for this under my post, so I wanted to send it straight over. Reply here if you have any questions.

Adapt the tone to your brand, keep it short, and preview it before you publish. Next, read [Choosing keywords that match the right comments](/resources/choosing-comment-keywords).`,
  },
  {
    slug: "choosing-comment-keywords",
    title: "Choosing keywords that match the right comments",
    description:
      "How keyword triggers work in Beevo, how to pick distinctive keywords, and when an any-comment trigger is the better choice.",
    category: "Setup",
    status: "published",
    publishedAt: "2026-11-25",
    author: "Beevo team",
    related: ["writing-your-private-reply", "how-comment-to-dm-works"],
    body: `A keyword trigger decides which comments receive your private reply. A good keyword makes sure the right people get your message — and nobody receives one they didn't ask for.

## How keyword matching works in Beevo

- A comment matches if it contains at least one of your keywords as a **whole word or phrase**: "guide" matches "Guide please!" but not "guided".
- Matching **ignores upper and lower case** and extra spaces: "guide", "Guide" and "GUIDE" all match.
- A phrase like "price list" must appear with its words in that order.
- Spelling must match exactly. There is no fuzzy or AI matching, so add common variants (for example "guide" and "guides") as separate keywords.
- You can add several keywords to one automation. A comment needs to contain only one of them.
- Each matching comment receives at most **one** private reply.

## Pick a word people wouldn't type by accident

The most common mistake is choosing a word that appears in ordinary comments. If your keyword is "yes", "love" or "nice", lots of people will match without meaning to request anything.

**Better keywords are:**

- **Specific to the offer:** GUIDE, RECIPE, PRICE, NOTES, PLAN, SIZE.
- **Short and easy to spell** on a phone keyboard.
- **Unusual in normal conversation**, so accidental matches are rare.

## Plurals and variants need their own keyword

Because Beevo matches whole words, a keyword never matches inside a longer word. "art" won't match "start" or "party" — and "guide" won't match "guides" either. If people are likely to write a variant, add it as another keyword. The builder's "Test a comment" box shows whether a sample comment would match before you publish.

## Tell people the exact word

Your caption or video should say the keyword clearly: "Comment **GUIDE** and I'll send it to you." Writing it in capital letters helps people notice it, even though matching ignores case.

## When to use an any-comment trigger instead

An **any-comment** trigger sends your reply to every eligible comment on the post. It works well when:

- You genuinely want to send the same message to everyone who comments, such as a confirmation for a giveaway entry where commenting is the entry method.
- Your post asks a question and every answer deserves the same resource.

It works poorly when the post naturally attracts general reactions ("so cute!"), because those commenters will also receive a private message. When in doubt, choose a keyword.

## Multiple automations, multiple keywords

You can run different automations on different posts, each with its own keywords and reply — within your plan's active-automation limit. Keep each automation focused on one promise so that your reply always matches what the person asked for.

## Test before you rely on it

1. Publish the automation.
2. Ask a friend (or use a second account) to comment with the keyword.
3. Check that the reply arrives, and look at the result in your delivery history.
4. Also comment without the keyword to confirm nothing is sent.

If something doesn't arrive, see [Understanding delivery statuses](/resources/understanding-delivery-status).`,
  },
  {
    slug: "understanding-delivery-status",
    title: "Understanding automation and delivery statuses",
    description:
      "What Active, Paused and Draft mean, and how to read Sent, Skipped and Not sent results in your Beevo delivery history.",
    category: "Troubleshooting",
    status: "published",
    publishedAt: "2026-11-26",
    author: "Beevo team",
    related: ["how-comment-to-dm-works", "instagram-account-eligibility"],
    body: `Beevo shows two kinds of status: the status of each **automation**, and the **delivery result** for each matching comment. Together they tell you what is running and what actually happened.

## Automation statuses

| Status | What it means | Counts toward active limit? |
|---|---|---|
| **Draft** | Saved but never published. Nothing is sent. | No |
| **Active** | Published and listening for new comments on the selected post. | Yes |
| **Paused** | Temporarily stopped. New comments are not answered while paused. | No |

You can pause an active automation at any time, edit it, and publish it again.

> Pausing doesn't "save up" comments for later. Instagram allows a private reply only within 7 days of a comment, so comments made while an automation is paused may become too old to answer.

## Delivery results

Every comment that matches an active automation gets one of these outcomes in your history:

### Sent

Instagram accepted the private reply. This is a **successful private reply** and counts toward your plan's monthly allowance. "Sent" means Instagram accepted the message; Instagram doesn't tell apps whether the person has opened it.

### Skipped

Beevo deliberately did not send a reply. Common reasons:

- The comment had **already received a private reply** (each comment can receive only one).
- The comment was posted by **your own account**.
- Your plan's **monthly reply allowance** has been used up.

Skipped results don't count toward your allowance.

### Not sent

Beevo tried to send, but Instagram did not accept the reply, or a requirement wasn't met. Beevo shows the reason it received, such as:

- **Outside the 7-day window** — the comment is too old for a private reply.
- **Permission missing or expired** — reconnect your Instagram account or check that message access for connected tools is on.
- **Account not eligible** — for example, the account is no longer a professional account.
- **Temporarily unavailable** — Instagram's platform was unavailable or limiting requests.

Not-sent results don't count toward your allowance.

## What to do when replies aren't arriving

1. **Check the automation is Active** and attached to the right post.
2. **Look at the delivery history** for the comment in question. The reason usually points to the fix.
3. **Confirm the comment matches** your keyword (or that you chose any-comment).
4. **Check the commenter's Requests folder.** If they don't follow you, the reply appears there, not in the main Inbox.
5. **Reconnect Instagram** if you see permission errors.
6. **Check your plan usage** on the Billing page.

If you still need help, [contact support](/help) and include the post and approximate comment time — never share your Instagram password with anyone, including us.

## What delivery history isn't

Delivery history is a factual record of what happened to each matching comment. It is not campaign analytics: Beevo doesn't track link clicks, sales, revenue or follower growth.`,
  },
  {
    slug: "reels-support-status",
    title: "Reels and comment-to-DM: what we're verifying",
    description: "Draft — Beevo's plan for enabling Reels after end-to-end verification.",
    category: "Getting started",
    status: "draft",
    publishedAt: "2026-11-27",
    author: "Beevo team",
    body: `This article will explain Reels support once Beevo has verified the complete official flow end to end. It is intentionally unpublished until then.

## What we are verifying

- Comment notifications for reels on connected professional accounts.
- Private reply delivery for reel comments within Meta's 7-day window.
- Correct media selection and status reporting for reels in the Beevo dashboard.`,
  },
];
