import type { AutomationPublishResult, AutomationValidationResult, ValidationIssue } from "@/lib/api/dashboard-contracts";
import type { Explained } from "@/lib/dashboard/errors";

/**
 * Result of publish / save / resume server actions. `kind` drives the builder:
 * - invalid       → server (or pre-check) rejected the configuration; `validation`/`issues` say where.
 * - not_published → the request certainly did not commit (request-status 404 or a definite rejection). Retrying is safe.
 * - uncertain     → the outcome is unknown (timeout, network, 5xx and request-status unavailable). Never shown as success;
 *                   the builder offers “Check again”, which calls checkPublishRequest with the same requestKey.
 * - error         → any other definite failure (permission, plan, version conflict…).
 */
export type PublishResponse =
  | { ok: true; data: AutomationPublishResult; recovered?: boolean }
  | { ok: false; kind: "invalid"; error: Explained; issues: ValidationIssue[]; validation?: AutomationValidationResult }
  | { ok: false; kind: "not_published" | "uncertain" | "error"; error: Explained };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
export const isRequestKey = (k: unknown): k is string => typeof k === "string" && UUID.test(k);

export function newRequestKey(): string {
  if (typeof crypto.randomUUID === "function") return crypto.randomUUID();
  const b = crypto.getRandomValues(new Uint8Array(16));
  b[6] = (b[6] & 0x0f) | 0x40;
  b[8] = (b[8] & 0x3f) | 0x80;
  const h = [...b].map((x) => x.toString(16).padStart(2, "0")).join("");
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`;
}

/** Narrow an unknown `details.validation` payload from a 422/409 to the contract shape. */
export function readValidation(details: Record<string, unknown> | undefined): AutomationValidationResult | undefined {
  const v = details?.validation as Partial<AutomationValidationResult> | undefined;
  if (!v || typeof v !== "object" || !Array.isArray(v.issues)) return undefined;
  return {
    valid: Boolean(v.valid),
    intent: v.intent === "draft" ? "draft" : "publish",
    issues: v.issues.filter((i): i is ValidationIssue => Boolean(i && typeof i === "object" && "code" in i && "field" in i)),
    conflicts: Array.isArray(v.conflicts) ? v.conflicts : [],
    usage: v.usage ?? null,
    plan: v.plan ?? null,
    checkedAt: typeof v.checkedAt === "string" ? v.checkedAt : new Date().toISOString(),
  };
}
