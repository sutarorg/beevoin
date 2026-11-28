import type { AuthError } from "@supabase/supabase-js";

export interface AuthFailure {
  code: "unauthorized" | "rate_limited" | "conflict" | "validation" | "unavailable";
  message: string;
  /** Set when the UI should offer a recovery action (B-010: resend the confirmation link). */
  reason?: "email_not_confirmed";
}

/** Maps Supabase Auth error codes to customer copy. Never reveals whether an email is registered beyond what Supabase does. */
export function authFailure(err: Pick<AuthError, "code" | "status">): AuthFailure {
  switch (err.code) {
    case "invalid_credentials":
      return { code: "unauthorized", message: "That email and password don’t match an account." };
    case "email_not_confirmed":
      return { code: "unauthorized", reason: "email_not_confirmed", message: "Please confirm your email first. Use the link we emailed you, or send a new one below — links expire after an hour." };
    case "over_request_rate_limit":
    case "over_email_send_rate_limit":
      return { code: "rate_limited", message: "Too many attempts. Please wait a few minutes and try again." };
    case "user_already_exists":
    case "email_exists":
      return { code: "conflict", message: "An account with this email already exists. Try logging in instead." };
    case "weak_password":
      return { code: "validation", message: "Choose a stronger password." };
    case "same_password":
      return { code: "validation", message: "Choose a password you haven’t used for this account." };
    default:
      return (err.status ?? 500) >= 500
        ? { code: "unavailable", message: "Sign-in is temporarily unavailable. Please try again shortly." }
        : { code: "unavailable", message: "That didn’t work. Please try again." };
  }
}
