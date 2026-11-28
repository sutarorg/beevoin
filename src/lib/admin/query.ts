/** Safe parsing of admin list search params. Anything unexpected is ignored rather than forwarded. */
export type SP = Record<string, string | string[] | undefined>;

export const one = (sp: SP, k: string): string | undefined => (typeof sp[k] === "string" ? (sp[k] as string) : undefined);
export const text = (sp: SP, k: string, max = 120): string | undefined => one(sp, k)?.trim().slice(0, max) || undefined;
export function pick<T extends string>(sp: SP, k: string, allowed: readonly T[]): T | undefined {
  const v = one(sp, k);
  return v && (allowed as readonly string[]).includes(v) ? (v as T) : undefined;
}
export const pageOf = (sp: SP) => Math.max(1, Math.min(100_000, Number.parseInt(one(sp, "page") ?? "1", 10) || 1));
export function dateOf(sp: SP, k: string): string | undefined {
  const v = one(sp, k);
  return v && /^\d{4}-\d{2}-\d{2}$/.test(v) && !Number.isNaN(Date.parse(v)) ? v : undefined;
}
/** Opaque IDs (customer, account, automation, event): conservative charset, bounded length. */
export function idOf(sp: SP, k: string): string | undefined {
  const v = one(sp, k);
  return v && /^[A-Za-z0-9_.:-]{1,80}$/.test(v) ? v : undefined;
}

/** Builds a link that keeps the current filters, with a patch applied (null removes a key). */
export function withParams(base: string, sp: SP, patch: Record<string, string | number | null>): string {
  const n = new URLSearchParams();
  for (const [k, v] of Object.entries(sp)) if (typeof v === "string" && v) n.set(k, v);
  for (const [k, v] of Object.entries(patch)) {
    if (v === null || v === "") n.delete(k);
    else n.set(k, String(v));
  }
  return `${base}${n.size ? `?${n}` : ""}`;
}
export const isFiltered = (sp: SP, keys: string[]) => keys.some((k) => Boolean(one(sp, k)));
