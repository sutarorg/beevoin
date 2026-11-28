import { formatCount } from "@/content/pricing";

const tz = "Asia/Kolkata";
const dateFmt = new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "short", year: "numeric", timeZone: tz });
const dateTimeFmt = new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "short", year: "numeric", hour: "numeric", minute: "2-digit", timeZone: tz });
const shortFmt = new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "short", timeZone: tz });

const valid = (iso: string | null | undefined): iso is string => Boolean(iso) && !Number.isNaN(Date.parse(iso as string));

export const fmtDate = (iso: string | null | undefined, fallback = "—") => (valid(iso) ? dateFmt.format(new Date(iso)) : fallback);
export const fmtDateTime = (iso: string | null | undefined, fallback = "—") => (valid(iso) ? dateTimeFmt.format(new Date(iso)) : fallback);
export const fmtShort = (iso: string | null | undefined, fallback = "—") => (valid(iso) ? shortFmt.format(new Date(iso)) : fallback);
export const fmtPeriod = (start?: string | null, end?: string | null) => (valid(start) && valid(end) ? `${fmtShort(start)} – ${fmtDate(end)}` : "—");

/** Paise → "₹1,499.00" (exact provider amount, never rounded away). */
export function fmtPaise(paise: number): string {
  return new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", minimumFractionDigits: 2 }).format(paise / 100);
}

export const fmtNum = formatCount;

export function fmtBytes(n: number | null | undefined): string {
  if (!n && n !== 0) return "—";
  if (n < 1024) return `${n} B`;
  if (n < 1024 ** 2) return `${(n / 1024).toFixed(1)} KB`;
  return `${(n / 1024 ** 2).toFixed(1)} MB`;
}

export function pct(used: number, limit: number): number {
  if (!limit) return 0;
  return Math.min(100, Math.round((used / limit) * 100));
}

export function greeting(name: string | null | undefined, now = new Date()): string {
  const h = Number(new Intl.DateTimeFormat("en-IN", { hour: "numeric", hourCycle: "h23", timeZone: tz }).format(now));
  const part = h < 12 ? "Good morning" : h < 17 ? "Good afternoon" : "Good evening";
  const first = name?.trim().split(/\s+/)[0];
  return first ? `${part}, ${first}` : part;
}

/** Quotes a user-chosen name for headings and dialogs without doubling quotes it already contains. */
export const quoteName = (name: string) => (/[“”"]/.test(name) ? `‘${name}’` : `“${name}”`);
