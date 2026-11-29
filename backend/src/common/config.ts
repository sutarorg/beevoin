/**
 * Environment validation. The process refuses to start with an invalid configuration.
 * In production every integration is required. In development/test an unset integration is reported as
 * `not_configured` and its endpoints return 503 `integration_not_configured` — never a fake success.
 */
export type AppEnv = "development" | "test" | "staging" | "production";
/**
 * How customers connect Instagram.
 * - `unified`: Instagram API with Unified Login (Facebook Login for Business + a configuration `config_id`, Business
 *   Integration System User token, graph.facebook.com). The only setup Meta offers to apps created since late Oct 2026.
 * - `instagram`: Instagram API with Instagram Login (Instagram app ID/secret, 60-day token, graph.instagram.com).
 *   Only for older Meta apps that still show "API setup with Instagram login".
 */
export type MetaLoginMode = "unified" | "instagram";

export interface DodoProducts {
  starter: { monthly: string; annual: string };
  growth: { monthly: string; annual: string };
  pro: { monthly: string; annual: string };
}

export interface AppConfig {
  appEnv: AppEnv;
  port: number;
  databaseUrl: string;
  /** Max pg connections per instance (Vercel Fluid reuses instances; keep small with Supavisor). */
  dbPoolMax: number;
  webAppUrl: string;
  corsOrigins: string[];
  supabase: { url: string; issuer: string; jwksUrl: string; secretKey: string | null; storageBucketPrefix: string };
  tokenEncryption: { key: Buffer; version: number } | null;
  meta: {
    loginMode: MetaLoginMode;
    /** Facebook Login for Business configuration ID (unified mode only). Not a secret. */
    configId: string | null;
    appId: string;
    appSecret: string;
    verifyToken: string;
    graphVersion: string;
    redirectUri: string;
    sendTimeoutMs: number;
    webhookBudgetMs: number;
  } | null;
  dodo: { apiKey: string; webhookSecret: string; environment: "test_mode" | "live_mode"; products: DodoProducts } | null;
  resend: { apiKey: string; from: string; supportInbox: string } | null;
  /**
   * Provider base URLs. Always the official hosts in staging/production. In development/test they may point at the
   * local QA emulators (~/qa/emulators) so the full UI journey can run without live credentials — never deployed.
   */
  providers: { metaAuthorize: string; metaApi: string; metaGraph: string; dodo: string | null; resend: string };
}

class ConfigError extends Error {}

type Env = Record<string, string | undefined>;

function req(env: Env, name: string, problems: string[]): string {
  const v = env[name]?.trim();
  if (!v) problems.push(`${name} is required`);
  return v ?? "";
}

function url(env: Env, name: string, problems: string[], opts: { https?: boolean } = {}): string {
  const v = req(env, name, problems);
  if (!v) return v;
  try {
    const u = new URL(v);
    if (opts.https && u.protocol !== "https:") problems.push(`${name} must use https`);
  } catch {
    problems.push(`${name} must be a URL`);
  }
  return v.replace(/\/+$/, "");
}

function int(env: Env, name: string, def: number, min: number, max: number, problems: string[]): number {
  const raw = env[name];
  if (raw === undefined || raw === "") return def;
  const n = Number(raw);
  if (!Number.isInteger(n) || n < min || n > max) problems.push(`${name} must be an integer between ${min} and ${max}`);
  return n;
}

/** All-or-nothing group: either every variable is set, or none (then the integration is "not configured"). */
function group(env: Env, names: string[], required: boolean, problems: string[]): boolean {
  const set = names.filter((n) => env[n]?.trim());
  if (set.length === 0) {
    if (required) problems.push(`${names.join(", ")} are required in this environment`);
    return false;
  }
  if (set.length !== names.length) {
    problems.push(`Set all or none of: ${names.join(", ")} (missing: ${names.filter((n) => !set.includes(n)).join(", ")})`);
    return false;
  }
  return true;
}

export function loadConfig(env: Env = process.env): AppConfig {
  const problems: string[] = [];
  const appEnvRaw = env.APP_ENV ?? "development";
  if (!["development", "test", "staging", "production"].includes(appEnvRaw)) problems.push("APP_ENV must be development, test, staging or production");
  const appEnv = appEnvRaw as AppEnv;
  const strict = appEnv === "production" || appEnv === "staging";
  const deployed = strict;

  const databaseUrl = req(env, "DATABASE_URL", problems);
  const webAppUrl = url(env, "WEB_APP_URL", problems, { https: deployed });
  const supabaseUrl = url(env, "SUPABASE_URL", problems, { https: deployed });

  let tokenEncryption: AppConfig["tokenEncryption"] = null;
  if (group(env, ["TOKEN_ENCRYPTION_KEY"], strict, problems)) {
    const key = Buffer.from(env.TOKEN_ENCRYPTION_KEY!, "base64");
    if (key.length !== 32) problems.push("TOKEN_ENCRYPTION_KEY must be 32 bytes, base64-encoded");
    tokenEncryption = { key, version: int(env, "TOKEN_ENCRYPTION_KEY_VERSION", 1, 1, 1000, problems) };
  }

  const loginModeRaw = env.META_LOGIN_MODE?.trim() || "unified";
  if (loginModeRaw !== "unified" && loginModeRaw !== "instagram") problems.push("META_LOGIN_MODE must be unified or instagram");
  const loginMode = loginModeRaw as MetaLoginMode;

  let meta: AppConfig["meta"] = null;
  if (group(env, ["META_APP_ID", "META_APP_SECRET", "META_WEBHOOK_VERIFY_TOKEN", "META_OAUTH_REDIRECT_URI"], strict, problems)) {
    const configId = env.META_LOGIN_CONFIG_ID?.trim() || null;
    if (loginMode === "unified" && !configId) problems.push("META_LOGIN_CONFIG_ID is required when META_LOGIN_MODE=unified (App Dashboard → API setup with Unified login → Configure your app)");
    if (configId && !/^\d{5,30}$/.test(configId)) problems.push("META_LOGIN_CONFIG_ID must be the numeric configuration ID");
    const graphVersion = env.META_GRAPH_VERSION?.trim() || "v27.0";
    if (!/^v\d+\.\d+$/.test(graphVersion)) problems.push("META_GRAPH_VERSION must look like v27.0");
    if ((env.META_WEBHOOK_VERIFY_TOKEN ?? "").length < 24) problems.push("META_WEBHOOK_VERIFY_TOKEN must be at least 24 characters");
    meta = {
      loginMode,
      configId: loginMode === "unified" ? configId : null,
      appId: env.META_APP_ID!.trim(),
      appSecret: env.META_APP_SECRET!.trim(),
      verifyToken: env.META_WEBHOOK_VERIFY_TOKEN!.trim(),
      graphVersion,
      redirectUri: url(env, "META_OAUTH_REDIRECT_URI", problems, { https: deployed }),
      sendTimeoutMs: int(env, "META_SEND_TIMEOUT_MS", 8000, 1000, 20000, problems),
      webhookBudgetMs: int(env, "META_WEBHOOK_BUDGET_MS", 15000, 2000, 60000, problems),
    };
  }

  let dodo: AppConfig["dodo"] = null;
  const productVars = ["DODO_PRODUCT_STARTER_MONTHLY", "DODO_PRODUCT_STARTER_ANNUAL", "DODO_PRODUCT_GROWTH_MONTHLY", "DODO_PRODUCT_GROWTH_ANNUAL", "DODO_PRODUCT_PRO_MONTHLY", "DODO_PRODUCT_PRO_ANNUAL"];
  if (group(env, ["DODO_API_KEY", "DODO_WEBHOOK_SECRET", "DODO_ENVIRONMENT", ...productVars], strict, problems)) {
    const environment = env.DODO_ENVIRONMENT as "test_mode" | "live_mode";
    if (environment !== "test_mode" && environment !== "live_mode") problems.push("DODO_ENVIRONMENT must be test_mode or live_mode");
    if (appEnv !== "production" && environment === "live_mode") problems.push("DODO_ENVIRONMENT=live_mode is only allowed when APP_ENV=production");
    const p = (n: string) => env[n]!.trim();
    dodo = {
      apiKey: p("DODO_API_KEY"),
      webhookSecret: p("DODO_WEBHOOK_SECRET"),
      environment,
      products: {
        starter: { monthly: p(productVars[0]), annual: p(productVars[1]) },
        growth: { monthly: p(productVars[2]), annual: p(productVars[3]) },
        pro: { monthly: p(productVars[4]), annual: p(productVars[5]) },
      },
    };
  }

  let resend: AppConfig["resend"] = null;
  if (group(env, ["RESEND_API_KEY", "EMAIL_FROM", "SUPPORT_INBOX"], strict, problems)) {
    resend = { apiKey: env.RESEND_API_KEY!.trim(), from: env.EMAIL_FROM!.trim(), supportInbox: env.SUPPORT_INBOX!.trim() };
  }

  const secretKey = env.SUPABASE_SECRET_KEY?.trim() || null;
  if (strict && !secretKey) problems.push("SUPABASE_SECRET_KEY is required in this environment");

  const overrideNames = ["META_AUTHORIZE_BASE_URL", "META_API_BASE_URL", "META_GRAPH_BASE_URL", "DODO_API_BASE_URL", "RESEND_API_BASE_URL"];
  const overrides = overrideNames.filter((n) => env[n]?.trim());
  if (strict && overrides.length) problems.push(`${overrides.join(", ")} must not be set when APP_ENV=${appEnv} (local QA emulators only)`);
  const base = (n: string, def: string) => (overrides.includes(n) ? url(env, n, problems) : def);
  const providers = {
    metaAuthorize: base("META_AUTHORIZE_BASE_URL", loginMode === "unified" ? "https://www.facebook.com" : "https://www.instagram.com"),
    metaApi: base("META_API_BASE_URL", "https://api.instagram.com"),
    metaGraph: base("META_GRAPH_BASE_URL", loginMode === "unified" ? "https://graph.facebook.com" : "https://graph.instagram.com"),
    dodo: overrides.includes("DODO_API_BASE_URL") ? url(env, "DODO_API_BASE_URL", problems) : null,
    resend: base("RESEND_API_BASE_URL", "https://api.resend.com"),
  };
  const port = int(env, "PORT", 3001, 1, 65535, problems);
  const dbPoolMax = int(env, "DB_POOL_MAX", 3, 1, 20, problems);

  const corsOrigins = [webAppUrl, ...(env.CORS_EXTRA_ORIGINS ?? "").split(",").map((s) => s.trim()).filter(Boolean)];

  if (problems.length) throw new ConfigError(`Invalid configuration:\n- ${problems.join("\n- ")}`);

  return {
    appEnv,
    port,
    databaseUrl,
    dbPoolMax,
    webAppUrl,
    corsOrigins,
    supabase: {
      url: supabaseUrl,
      issuer: env.SUPABASE_JWT_ISSUER?.trim() || `${supabaseUrl}/auth/v1`,
      jwksUrl: `${supabaseUrl}/auth/v1/.well-known/jwks.json`,
      secretKey,
      storageBucketPrefix: env.STORAGE_BUCKET_PREFIX?.trim() || "beevo",
    },
    tokenEncryption,
    meta,
    dodo,
    resend,
    providers,
  };
}

export const APP_CONFIG = Symbol("APP_CONFIG");
