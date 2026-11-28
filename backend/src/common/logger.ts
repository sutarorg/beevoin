import { currentCorrelationId, requestContext } from "./context.js";

/**
 * Structured JSON logger. Values under sensitive keys are replaced before anything is written,
 * and string values that look like bearer tokens or Graph access tokens are masked.
 */
type Level = "debug" | "info" | "warn" | "error";
export type LogFields = Record<string, unknown>;

const SENSITIVE_KEY = /(token|secret|password|authorization|cookie|signature|api[-_]?key|code_verifier|^code$|access|refresh|ciphertext|card|cvv)/i;
const TOKEN_LIKE = /\b(Bearer\s+[A-Za-z0-9._~+/-]+=*|IG[A-Za-z0-9]{20,}|EA[A-Za-z0-9]{20,}|sb_secret_[A-Za-z0-9_-]+|whsec_[A-Za-z0-9+/=]+|re_[A-Za-z0-9_]{10,})/g;

export function redact(value: unknown, depth = 0): unknown {
  if (depth > 6) return "[depth]";
  if (typeof value === "string") return value.replace(TOKEN_LIKE, "[redacted]");
  if (Array.isArray(value)) return value.slice(0, 50).map((v) => redact(v, depth + 1));
  if (value instanceof Error) return { name: value.name, message: redact(value.message, depth + 1) };
  if (value && typeof value === "object") {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) out[k] = SENSITIVE_KEY.test(k) ? "[redacted]" : redact(v, depth + 1);
    return out;
  }
  return value;
}

const minLevel: Record<Level, number> = { debug: 10, info: 20, warn: 30, error: 40 };
const threshold = minLevel[(process.env.LOG_LEVEL as Level) ?? "info"] ?? 20;
let sink: (line: string) => void = (line) => process.stdout.write(`${line}\n`);

/** Tests capture log output to assert that nothing secret is written. */
export function setLogSink(fn: (line: string) => void) {
  sink = fn;
}

function write(level: Level, msg: string, fields: LogFields = {}) {
  if (minLevel[level] < threshold) return;
  const store = requestContext.getStore();
  const line = JSON.stringify({
    t: new Date().toISOString(),
    level,
    msg,
    correlationId: currentCorrelationId(),
    userId: store?.userId,
    ...(redact(fields) as LogFields),
  });
  sink(line);
}

export const log = {
  debug: (msg: string, f?: LogFields) => write("debug", msg, f),
  info: (msg: string, f?: LogFields) => write("info", msg, f),
  warn: (msg: string, f?: LogFields) => write("warn", msg, f),
  error: (msg: string, f?: LogFields) => write("error", msg, f),
};
