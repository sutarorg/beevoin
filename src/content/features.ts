export interface Feature {
  id: string;
  title: string;
  short: string;
  image: string;
  imageWidth: number;
  imageHeight: number;
  /** Long-form explanation for /features. */
  details: string[];
  limits?: string[];
}

export const features: Feature[] = [
  {
    id: "comment-to-dm",
    title: "Comment-to-DM",
    short: "Send a configured private reply after an eligible comment.",
    image: "/images/feature-comment-to-dm.png",
    imageWidth: 806,
    imageHeight: 518,
    details: [
      "When someone comments on a post you’ve selected, Instagram notifies Beevo. If the comment matches your automation’s trigger, Beevo sends that person the private reply you wrote, using Instagram’s private reply feature.",
      "The reply appears in the commenter’s Instagram inbox if they follow you, or in their message Requests if they don’t. Instagram adds a link back to the post they commented on.",
    ],
    limits: [
      "Works with eligible posts on Instagram professional (Business or Creator) accounts.",
      "Reels will be enabled only after the complete flow has been verified end to end.",
      "Story, Live and ad comments are not supported.",
    ],
  },
  {
    id: "keyword-triggers",
    title: "Keyword Triggers",
    short: "Match comments containing your configured keywords.",
    image: "/images/feature-keyword.png",
    imageWidth: 526,
    imageHeight: 567,
    details: [
      "Add one or more keywords — for example GUIDE, PRICE or LINK. A comment that contains any of them as a whole word or phrase triggers the reply. Matching ignores upper and lower case, so “guide”, “Guide” and “GUIDE” all match — but “guided” doesn’t.",
      "Choose distinctive keywords. Everyday words like “yes” or “love” appear in ordinary comments and would trigger replies people didn’t ask for.",
    ],
  },
  {
    id: "any-comment",
    title: "Any-Comment Trigger",
    short: "Trigger your reply for every eligible comment.",
    image: "/images/feature-any-comment.png",
    imageWidth: 676,
    imageHeight: 549,
    details: [
      "Turn on any-comment mode when every comment on a post should receive the same private reply, such as a giveaway entry confirmation or a resource you’ve promised to everyone who comments.",
      "Each eligible comment still receives at most one private reply, and your own account’s comments are skipped.",
    ],
  },
  {
    id: "one-private-reply",
    title: "One Private Reply",
    short: "Send one initial message with supported text and links.",
    image: "/images/feature-private-reply.png",
    imageWidth: 622,
    imageHeight: 555,
    details: [
      "Instagram allows a business to send exactly one private reply per comment, within 7 days of the comment. Beevo is built around that rule: it sends one initial message containing your text and any supported link.",
      "If the person replies to you, you can continue the conversation yourself in the Instagram app. Beevo does not send follow-ups, sequences or broadcasts.",
    ],
  },
  {
    id: "automation-management",
    title: "Automation Management",
    short: "Publish, pause and edit your automations.",
    image: "/images/feature-manage.png",
    imageWidth: 532,
    imageHeight: 596,
    details: [
      "Create an automation as a draft, check it, and publish it when you’re ready. Pause it at any time, for example when an offer ends, and edit the trigger or reply text when something changes.",
      "Active automations count toward your plan’s active-automation limit. Paused and draft automations do not.",
    ],
  },
  {
    id: "status-history",
    title: "Status & Delivery History",
    short: "Review automation status and actual delivery results.",
    image: "/images/feature-status.png",
    imageWidth: 410,
    imageHeight: 567,
    details: [
      "Every matching comment gets a clear outcome: sent, skipped (for example, because the comment already received a reply) or not sent, with the reason Instagram or Beevo reported.",
      "History records what actually happened. It is not campaign analytics — Beevo doesn’t track clicks, sales or revenue.",
    ],
  },
];

export const deliveryNote =
  "Delivery depends on account eligibility, Meta permissions, Instagram API availability and Instagram’s private reply rules. Beevo can’t guarantee that every reply is delivered.";
