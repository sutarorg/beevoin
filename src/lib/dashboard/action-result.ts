import type { Explained } from "./errors";

/** Serializable result returned by dashboard server actions to client components. */
export type ActionResult<T = null> =
  | { ok: true; data: T; message?: string }
  | { ok: false; error: Explained; fieldErrors?: Partial<Record<string, string>> };
