/** Server fallback copy for validation codes — identical wording to the builder (src/lib/automation/validate.ts). */
import { keywordRules } from "./keywords.js";
import { replyRules } from "./message.js";

export const nameRules = { maxLength: 80 } as const;

export type ValidationField = "name" | "account" | "media" | "trigger" | "keywords" | "reply_text" | "reply_links" | "plan" | "conflict";
export type ValidationCode =
  | "name_required" | "name_too_long"
  | "account_required" | "account_not_found" | "account_disconnected" | "permission_expired" | "permission_missing" | "not_professional_account" | "account_over_allowance"
  | "media_required" | "media_unavailable" | "media_unsupported" | "reels_not_supported" | "comments_disabled"
  | "trigger_required"
  | "keywords_required" | "keyword_empty" | "keyword_too_long" | "keyword_no_letters" | "keyword_duplicate" | "keywords_too_many" | "keyword_redundant"
  | "reply_text_required" | "reply_too_long" | "link_invalid" | "link_not_https" | "link_too_long" | "link_duplicate" | "links_too_many"
  | "subscription_inactive" | "automation_limit_reached" | "reply_allowance_reached"
  | "automation_conflict" | "meta_sending_unavailable";

export const issueCopy: Record<ValidationCode, string> = {
  name_required: "Give this automation a name so you can find it later.",
  name_too_long: `Keep the name to ${nameRules.maxLength} characters or fewer.`,
  account_required: "Choose the Instagram account this automation uses.",
  account_not_found: "This Instagram account is no longer connected to your Beevo account.",
  account_disconnected: "This account is disconnected. Reconnect it to use it.",
  permission_expired: "Instagram permission expired. Reconnect the account to approve Beevo again.",
  permission_missing: "A required Instagram permission wasn’t approved. Reconnect and allow all permissions.",
  not_professional_account: "Only Instagram Business or Creator accounts can be used.",
  account_over_allowance: "This account is beyond your plan’s Instagram account allowance.",
  media_required: "Choose the post this automation watches.",
  media_unavailable: "This post was deleted, archived or can’t be read. Choose another post.",
  media_unsupported: "This type of content isn’t supported. Choose a post.",
  reels_not_supported: "Reels aren’t available for this account yet. Choose a post.",
  comments_disabled: "Comments are turned off on this post, so nobody can trigger a reply.",
  trigger_required: "Choose when Beevo should reply.",
  keywords_required: "Add at least one keyword, or switch to “Any comment”.",
  keyword_empty: "Type a keyword first.",
  keyword_too_long: `Keywords can be up to ${keywordRules.maxLength} characters.`,
  keyword_no_letters: "A keyword needs at least one letter, number or emoji.",
  keyword_duplicate: "That keyword is already added.",
  keywords_too_many: `You can add up to ${keywordRules.maxCount} keywords.`,
  keyword_redundant: "Already covered by a shorter keyword — it can be removed.",
  reply_text_required: "Write the message people will receive.",
  reply_too_long: `The message (text and links together) must be ${replyRules.maxBytes.toLocaleString("en-IN")} bytes or less — Instagram’s limit.`,
  link_invalid: "Enter a complete web address, like https://example.com/guide.",
  link_not_https: "Use a secure https:// link.",
  link_too_long: `Links can be up to ${replyRules.maxLinkLength} characters.`,
  link_duplicate: "This link is already added.",
  links_too_many: `You can add up to ${replyRules.maxLinks} links.`,
  subscription_inactive: "Publishing needs an active plan. You can still save a draft.",
  automation_limit_reached: "All active automation slots on your plan are in use. Pause another automation or change plan.",
  reply_allowance_reached: "Your monthly private-reply allowance is used up. This automation won’t send replies until it resets.",
  automation_conflict: "Another active automation on this post would reply to the same comments.",
  meta_sending_unavailable: "Instagram isn’t accepting private replies for this account right now. Reconnect it or try again later.",
};
