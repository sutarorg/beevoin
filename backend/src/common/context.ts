import { AsyncLocalStorage } from "node:async_hooks";
import { randomUUID } from "node:crypto";

export interface RequestContext {
  correlationId: string;
  userId?: string;
  startedAt: number;
}

export const requestContext = new AsyncLocalStorage<RequestContext>();

const VALID_ID = /^[A-Za-z0-9._-]{8,64}$/;

/** Accepts a caller-supplied correlation ID only when it is safe to log; otherwise generates one. */
export function correlationIdFrom(header: string | string[] | undefined): string {
  const v = Array.isArray(header) ? header[0] : header;
  return v && VALID_ID.test(v) ? v : randomUUID();
}

export function currentCorrelationId(): string {
  return requestContext.getStore()?.correlationId ?? "no-request";
}
