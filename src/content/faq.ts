import { plans, formatINR, formatCount } from "./pricing";

export interface FaqItem {
  q: string;
  /** Plain text answer; supports **bold** and [links](/path) via the Markdown renderer. */
  a: string;
}
export interface FaqGroup {
  id: string;
  title: string;
  items: FaqItem[];
}

const planLines = plans
  .map(
    (p) =>
      `- **${p.name}** — ${formatINR(p.price.monthly)}/month or ${formatINR(p.price.annual)}/year: ${p.limits.instagramAccounts} Instagram account${p.limits.instagramAccounts > 1 ? "s" : ""}, ${p.limits.activeAutomations} active automations, ${formatCount(p.limits.successfulRepliesPerMonth)} successful private replies per billing month${p.extras.dataExport ? ", data export" : ""}${p.extras.prioritySupport ? ", priority support" : ""}.`,
  )
  .join("\n");

export const faqGroups: FaqGroup[] = [
  {
    id: "basics",
    title: "The basics",
    items: [
      {
        q: "What does Beevo do?",
        a: "Beevo automatically sends **one configured private reply** to a person who comments on an Instagram post you've selected. You choose the post, decide whether every comment or only comments with certain keywords should trigger the reply, and write the message. Beevo then sends it and records what happened.",
      },
      {
        q: "What doesn't Beevo do?",
        a: "Beevo doesn't reply publicly to comments, send general DM automation, automate Stories, send follow-up sequences or broadcasts, run an AI chatbot, write replies with AI, provide a CRM or shared inbox, or track sales and revenue. It focuses on one job: a timely private reply to people who commented.",
      },
      {
        q: "Does Beevo guarantee more sales or followers?",
        a: "No. Beevo sends a private reply; what happens next depends on your content, your offer and your audience. We don't promise conversions, revenue or growth.",
      },
    ],
  },
  {
    id: "eligibility",
    title: "Eligibility",
    items: [
      {
        q: "Which Instagram accounts can I connect?",
        a: "Instagram **professional accounts** — Business or Creator. Instagram's platform doesn't allow apps to send private replies for personal accounts. See the [eligibility checklist](/resources/instagram-account-eligibility).",
      },
      {
        q: "Do I need a Facebook Page?",
        a: "It depends on the connection method Meta uses for your account. Some methods connect directly to an Instagram professional account; others need the Instagram account to be linked to a Facebook Page. The connection screen tells you if a Page is needed.",
      },
      {
        q: "Can I connect more than one Instagram account?",
        a: "Yes, up to your plan's limit: Starter allows 1, Growth allows 2 and Pro allows 5 Instagram accounts.",
      },
    ],
  },
  {
    id: "permissions",
    title: "Permissions & security",
    items: [
      {
        q: "Do I have to share my Instagram password?",
        a: "No. You connect Beevo by approving permissions on Instagram's own authorisation screen. Beevo never asks for, sees or stores your Instagram password. If anyone asks for your password claiming to be Beevo, don't share it.",
      },
      {
        q: "What permissions does Beevo request, and why?",
        a: "Beevo requests only what comment-to-DM needs: basic account information (to show which account is connected and list your eligible posts), access to comments on your media (to detect matching comments) and the ability to send private replies. The authorisation screen lists the exact permissions before you approve.",
      },
      {
        q: "How do I disconnect Beevo?",
        a: "You can disconnect an Instagram account from the Instagram Accounts page in Beevo. You can also remove Beevo's access at any time from the apps and websites section of your Instagram account's security settings. Once access is removed, Beevo can no longer send replies for that account.",
      },
      {
        q: "Is using an automation tool against Instagram's rules?",
        a: "Instagram provides an official private reply feature for apps, with documented rules: one message per comment, sent within 7 days. Beevo is designed to work only through Instagram's official platform and within those rules. Tools that log in with your password or automate the Instagram app itself work outside the official platform.",
      },
    ],
  },
  {
    id: "media",
    title: "Media support",
    items: [
      {
        q: "Which content can I automate?",
        a: "Eligible **feed posts** on your connected professional account.",
      },
      {
        q: "Does Beevo work with Reels?",
        a: "Not yet. Meta's platform documents private replies for reels, but Beevo will enable Reels only after we've verified the complete flow end to end. We'll update this page when Reels are available.",
      },
      {
        q: "What about Stories, Live videos or ads?",
        a: "Beevo doesn't support Story, Live or ad comments.",
      },
      {
        q: "Can I automate old posts?",
        a: "You can select an older eligible post, but Instagram only allows a private reply **within 7 days of a comment**. Comments older than that can't receive a reply, so automations work best on recent posts.",
      },
    ],
  },
  {
    id: "triggers",
    title: "Triggers & keywords",
    items: [
      {
        q: "What's the difference between a keyword trigger and an any-comment trigger?",
        a: "A **keyword trigger** replies only when a comment contains one of your keywords as a whole word or phrase. An **any-comment trigger** replies to every eligible comment on the post. Either way, each comment receives at most one private reply.",
      },
      {
        q: "Are keywords case-sensitive?",
        a: "No. “guide”, “Guide” and “GUIDE” all match the keyword GUIDE. Keywords match whole words or phrases, so “guide” matches “Guide please!” but not “guided” — see [choosing keywords](/resources/choosing-comment-keywords).",
      },
      {
        q: "Can one automation have several keywords?",
        a: "Yes. A comment needs to contain only one of them to match.",
      },
      {
        q: "Will my own comments trigger a reply?",
        a: "No. Comments from your own connected account are skipped.",
      },
    ],
  },
  {
    id: "replies",
    title: "Reply rules & delivery",
    items: [
      {
        q: "How many messages does each commenter receive?",
        a: "One initial private reply per matching comment. Instagram allows only one private reply per comment, and further messages only if the person responds — and Beevo doesn't send follow-ups. If someone replies to you, continue the conversation yourself in Instagram.",
      },
      {
        q: "What can the private reply contain?",
        a: "Text and supported links. Keep it short and include the link you promised in the first message, because there may not be a second one. See [writing your private reply](/resources/writing-your-private-reply).",
      },
      {
        q: "Where does the commenter see my reply?",
        a: "In their Instagram Inbox if they follow you, or in their message **Requests** if they don't. Instagram includes a link to the post they commented on.",
      },
      {
        q: "Is every reply guaranteed to be delivered?",
        a: "No. Delivery depends on account eligibility, the permissions you granted, Instagram's platform availability and Instagram's private reply rules (such as the 7-day window). Beevo records each outcome — sent, skipped or not sent — with the reason. See [delivery statuses](/resources/understanding-delivery-status).",
      },
      {
        q: "How quickly are replies sent?",
        a: "Beevo processes matching comments as Instagram notifies us, so replies usually go out shortly after the comment. Timing can vary with Instagram's notifications and platform limits, especially when a post receives many comments at once.",
      },
    ],
  },
  {
    id: "plans",
    title: "Plans & limits",
    items: [
      {
        q: "What plans are available?",
        a: `${planLines}\n\nAll plans include the same core automation features. See [Pricing](/pricing).`,
      },
      {
        q: "What counts as a successful private reply?",
        a: "A reply Instagram accepted. Skipped and not-sent results don't count toward your monthly allowance.",
      },
      {
        q: "What happens if I reach my monthly reply allowance?",
        a: "Beevo stops sending new private replies for the rest of that billing month and records matching comments as skipped. Your allowance resets at the start of your next billing month, or you can move to a plan with a higher allowance.",
      },
      {
        q: "What counts as an active automation?",
        a: "A published automation that's currently running. Paused and draft automations don't count toward the limit.",
      },
      {
        q: "Is there a free plan or free trial?",
        a: "No. Beevo doesn't offer a free plan or a free trial. Starter is the lowest-priced plan.",
      },
    ],
  },
  {
    id: "billing",
    title: "Billing",
    items: [
      {
        q: "What currency are prices in?",
        a: "Indian rupees (INR). Any applicable taxes are shown before you pay.",
      },
      {
        q: "How does annual billing work?",
        a: "Annual plans are billed once a year at 10 times the monthly price — equivalent to two months free compared with paying monthly for a year.",
      },
      {
        q: "Can I cancel?",
        a: "Yes. You can cancel from your billing settings. Your plan stays active until the end of the period you've already paid for, and you won't be charged again. Payments are non-refundable. See the [Cancellation Policy](/cancellation-policy) for details.",
      },
      {
        q: "Can I change plans?",
        a: "Yes, you can move between plans from your billing settings. If you move to a plan with lower limits, you may need to pause automations or disconnect accounts to fit the new limits.",
      },
    ],
  },
  {
    id: "data",
    title: "Data & privacy",
    items: [
      {
        q: "What data does Beevo store?",
        a: "Your Beevo account details, your connected Instagram account identifiers, your automation settings, and the information needed to process and record replies — such as comment text, the commenter's Instagram-scoped ID and username, and delivery results. Full details are in the [Privacy Policy](/privacy-policy).",
      },
      {
        q: "Does Beevo sell my data or my followers' data?",
        a: "No. Beevo doesn't sell personal data, and it doesn't scrape follower lists or collect leads.",
      },
      {
        q: "Can I delete my data?",
        a: "Yes. You can request deletion of your account and associated data. See the [Privacy Policy](/privacy-policy) for how requests are handled.",
      },
    ],
  },
];
