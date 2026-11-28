/** Public (unauthenticated) support contracts. Authentication itself is handled by Supabase Auth (see src/lib/auth). Dashboard contracts live in ./dashboard-contracts.ts.
 * Request/response contracts the Beevo backend is expected to implement. Paths are relative to BEEVO_API_URL. */
export const endpoints = {
  contact: "/v1/support/contact",
  helpRequest: "/v1/support/requests",
} as const;

export type ContactTopic = "sales" | "billing" | "account" | "privacy" | "partnership" | "other";
export interface ContactRequest { name: string; email: string; topic: ContactTopic; message: string }
export interface ContactResponse { reference: string }

export type HelpCategory = "connection" | "automation" | "delivery" | "billing" | "account" | "other";
export interface HelpRequest { name: string; email: string; category: HelpCategory; subject: string; message: string; instagramUsername?: string }
export interface HelpResponse { reference: string }
