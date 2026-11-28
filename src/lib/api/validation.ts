import type { FieldErrors } from "./types";

/** Tiny, dependency-free validators shared by client (instant feedback) and server (authoritative). */
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

export const limits = {
  name: { min: 2, max: 80 },
  message: { min: 20, max: 4000 },
  password: { min: 10, max: 128 },
  subject: { max: 120 },
} as const;

export function str(v: FormDataEntryValue | null | undefined): string {
  return typeof v === "string" ? v.trim() : "";
}

export function email(v: string): string | undefined {
  if (!v) return "Enter your email address.";
  if (v.length > 254 || !EMAIL.test(v)) return "Enter a valid email address, like name@example.com.";
}
export function name(v: string): string | undefined {
  if (!v) return "Enter your name.";
  if (v.length < limits.name.min) return `Name must be at least ${limits.name.min} characters.`;
  if (v.length > limits.name.max) return `Name must be ${limits.name.max} characters or fewer.`;
}
export function password(v: string): string | undefined {
  if (!v) return "Enter a password.";
  if (v.length < limits.password.min) return `Use at least ${limits.password.min} characters.`;
  if (v.length > limits.password.max) return `Use ${limits.password.max} characters or fewer.`;
  if (!/[A-Za-z]/.test(v) || !/\d/.test(v)) return "Include at least one letter and one number.";
}
export function message(v: string): string | undefined {
  if (!v) return "Enter a message.";
  if (v.length < limits.message.min) return `Please add a little more detail (at least ${limits.message.min} characters).`;
  if (v.length > limits.message.max) return `Keep your message under ${limits.message.max} characters.`;
}
export function required(v: string, label: string): string | undefined {
  if (!v) return `${label} is required.`;
}

export function compact<F extends string>(errors: Record<F, string | undefined>): FieldErrors<F> {
  return Object.fromEntries(Object.entries(errors).filter(([, v]) => Boolean(v))) as FieldErrors<F>;
}
