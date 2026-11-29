/**
 * Integration-test harness. Uses a REAL PostgreSQL 17 (scripts/local-db.mjs) with the real migrations,
 * the real RLS policies and the least-privilege `beevo_api` role. Only two things are substituted:
 *  - the Supabase JWKS → a local ES256 key pair (tokens are signed exactly like Supabase access tokens);
 *  - outbound HTTP (Meta / Dodo / Resend / Supabase Admin) → a scripted transport (`ProviderStub`) that returns
 *    the response shapes documented by each provider. These fixtures exist only under test/.
 */
import "reflect-metadata";
import { readdir, readFile } from "node:fs/promises";
import { randomUUID } from "node:crypto";
import type { INestApplication, Provider } from "@nestjs/common";
import { exportJWK, generateKeyPair, SignJWT, createLocalJWKSet, type JWK } from "jose";
import pg from "pg";
import { createApp } from "../../src/bootstrap.js";
import { JWT_KEY_SOURCE } from "../../src/common/auth.js";
import { loadConfig, type AppConfig } from "../../src/common/config.js";
import { HTTP_FETCH, type FetchLike } from "../../src/common/http-client.js";
import { setLogSink } from "../../src/common/logger.js";

const PG_PORT = Number(process.env.LOCAL_PG_PORT ?? 5498);
const ADMIN_URL = (db: string) => `postgres://postgres:postgres@127.0.0.1:${PG_PORT}/${db}`;
const API_URL = (db: string) => `postgres://beevo_api:beevo_api_local@127.0.0.1:${PG_PORT}/${db}`;
const ROOT = new URL("../../../", import.meta.url); // dist-test/test/support → backend/

export const SUPABASE_URL = "https://test-project.supabase.co";

export interface StubCall { method: string; url: string; headers: Record<string, string>; body: string }
export type StubHandler = (call: StubCall) => Promise<Response> | Response;

/** Scripted outbound HTTP. Unmatched requests fail loudly (a test never silently "succeeds" against nothing). */
export class ProviderStub {
  calls: StubCall[] = [];
  private routes: { method: string; pattern: RegExp; handler: StubHandler; times: number }[] = [];

  on(method: string, pattern: RegExp, handler: StubHandler, times = Infinity) {
    this.routes.unshift({ method, pattern, handler, times });
    return this;
  }
  reset() {
    this.calls = [];
    this.routes = [];
  }
  callsTo(pattern: RegExp) {
    return this.calls.filter((c) => pattern.test(c.url));
  }
  fetch: FetchLike = async (input, init = {}) => {
    const headers: Record<string, string> = {};
    new Headers(init.headers).forEach((v, k) => (headers[k] = v));
    const body = typeof init.body === "string" ? init.body : init.body instanceof URLSearchParams ? init.body.toString() : init.body ? "[binary]" : "";
    const call: StubCall = { method: (init.method ?? "GET").toUpperCase(), url: input, headers, body };
    this.calls.push(call);
    const route = this.routes.find((r) => r.method === call.method && r.pattern.test(input) && r.times > 0);
    if (!route) throw new Error(`ProviderStub: no route for ${call.method} ${input}`);
    route.times--;
    if (init.signal?.aborted) throw new DOMException("aborted", "AbortError");
    return await new Promise<Response>((resolve, reject) => {
      init.signal?.addEventListener("abort", () => reject(new DOMException("aborted", "AbortError")));
      Promise.resolve(route.handler(call)).then(resolve, reject);
    });
  };
}

export const json = (status: number, body: unknown, headers: Record<string, string> = {}) =>
  new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json", ...headers } });

export interface Harness {
  app: INestApplication;
  baseUrl: string;
  config: AppConfig;
  stub: ProviderStub;
  sql: pg.Pool; // owner connection for assertions/fixtures
  logs: string[];
  token(userId: string, extra?: Record<string, unknown>): Promise<string>;
  createUser(opts?: { email?: string; name?: string; verified?: boolean; admin?: boolean }): Promise<{ id: string; email: string; token: string }>;
  request(method: string, path: string, opts?: { token?: string; body?: unknown; headers?: Record<string, string>; rawBody?: string; form?: FormData }): Promise<{ status: number; body: ApiBody; headers: Headers; text: string }>;
  /** Runs SQL exactly like a customer request: as the least-privileged API role with that user's JWT claims (RLS on). */
  asUserSql(userId: string, query: string): Promise<Record<string, number | string | null>[]>;
  close(): Promise<void>;
}

export interface ApiBody {
  data?: unknown;
  message?: string;
  code?: string;
  fieldErrors?: Record<string, string>;
  details?: Record<string, unknown>;
  [k: string]: unknown;
}

async function prepareDatabase(dbName: string) {
  const admin = new pg.Client({ connectionString: ADMIN_URL("postgres") });
  await admin.connect();
  await admin.query(`drop database if exists ${dbName} with (force)`);
  await admin.query(`create database ${dbName}`);
  await admin.end();
  const c = new pg.Client({ connectionString: ADMIN_URL(dbName) });
  await c.connect();
  await c.query(await readFile(new URL("scripts/supabase-shim.sql", ROOT), "utf8"));
  const dir = new URL("prisma/migrations/", ROOT);
  const entries = (await readdir(dir, { withFileTypes: true })).filter((e) => e.isDirectory()).map((e) => e.name).sort();
  for (const name of entries) await c.query(await readFile(new URL(`${name}/migration.sql`, dir), "utf8"));
  await c.query(`alter role beevo_api with login password 'beevo_api_local'`);
  await c.end();
}

export const TEST_ENCRYPTION_KEY = Buffer.alloc(32, 7).toString("base64");

export function testEnv(dbName: string, extra: Record<string, string> = {}): Record<string, string> {
  return {
    APP_ENV: "test",
    DATABASE_URL: API_URL(dbName),
    DB_POOL_MAX: "6",
    WEB_APP_URL: "http://localhost:3000",
    SUPABASE_URL,
    SUPABASE_SECRET_KEY: "sb_secret_test_only",
    TOKEN_ENCRYPTION_KEY: TEST_ENCRYPTION_KEY,
    // Most suites exercise the Instagram Login path; test/integration/oauth-unified.test.ts overrides this.
    META_LOGIN_MODE: "instagram",
    META_APP_ID: "1234567890",
    META_APP_SECRET: "test-app-secret-not-real",
    META_WEBHOOK_VERIFY_TOKEN: "verify-token-for-tests-only-123456",
    META_OAUTH_REDIRECT_URI: "http://localhost:3000/dashboard/instagram/callback",
    META_SEND_TIMEOUT_MS: "1500",
    META_WEBHOOK_BUDGET_MS: "5000",
    DODO_API_KEY: "dodo_test_key",
    DODO_WEBHOOK_SECRET: "whsec_" + Buffer.from("dodo-webhook-secret-for-tests!!").toString("base64"),
    DODO_ENVIRONMENT: "test_mode",
    DODO_PRODUCT_STARTER_MONTHLY: "pdt_starter_m",
    DODO_PRODUCT_STARTER_ANNUAL: "pdt_starter_a",
    DODO_PRODUCT_GROWTH_MONTHLY: "pdt_growth_m",
    DODO_PRODUCT_GROWTH_ANNUAL: "pdt_growth_a",
    DODO_PRODUCT_PRO_MONTHLY: "pdt_pro_m",
    DODO_PRODUCT_PRO_ANNUAL: "pdt_pro_a",
    RESEND_API_KEY: "re_test_key_not_real",
    EMAIL_FROM: "Beevo <no-reply@mail.beevo.test>",
    SUPPORT_INBOX: "support@beevo.test",
    ...extra,
  };
}

export async function startHarness(opts: { db?: string; env?: Record<string, string>; overrides?: Provider[] } = {}): Promise<Harness> {
  const dbName = opts.db ?? `beevo_t_${process.pid}_${Math.floor(Math.random() * 1e6)}`;
  await prepareDatabase(dbName);
  const { publicKey, privateKey } = await generateKeyPair("ES256");
  const jwk: JWK = { ...(await exportJWK(publicKey)), kid: "test-key", alg: "ES256", use: "sig" };
  const keySource = createLocalJWKSet({ keys: [jwk] });
  const stub = new ProviderStub();
  const logs: string[] = [];
  setLogSink((l) => logs.push(l));
  const config = loadConfig(testEnv(dbName, opts.env));
  const app = await createApp(config, [
    { provide: JWT_KEY_SOURCE, useValue: keySource },
    { provide: HTTP_FETCH, useValue: stub.fetch },
    ...(opts.overrides ?? []),
  ]);
  await app.listen(0, "127.0.0.1");
  const address = app.getHttpServer().address() as { port: number };
  const baseUrl = `http://127.0.0.1:${address.port}`;
  const sql = new pg.Pool({ connectionString: ADMIN_URL(dbName), max: 4 });

  const token = (userId: string, extra: Record<string, unknown> = {}) =>
    new SignJWT({ role: "authenticated", aal: "aal1", session_id: randomUUID(), ...extra })
      .setProtectedHeader({ alg: "ES256", kid: "test-key" })
      .setSubject(userId)
      .setIssuer(`${SUPABASE_URL}/auth/v1`)
      .setAudience("authenticated")
      .setIssuedAt()
      .setExpirationTime("1h")
      .sign(privateKey);

  return {
    app,
    baseUrl,
    config,
    stub,
    sql,
    logs,
    token,
    async createUser(o = {}) {
      const id = randomUUID();
      const email = o.email ?? `u_${id.slice(0, 8)}@example.test`;
      await sql.query(
        `insert into auth.users (id, email, email_confirmed_at, raw_user_meta_data) values ($1, $2, $3, $4)`,
        [id, email, o.verified === false ? null : new Date(), JSON.stringify({ full_name: o.name ?? "Test User", terms_accepted_at: new Date().toISOString(), plan_intent: "growth", interval_intent: "monthly" })],
      );
      if (o.admin) await sql.query(`insert into app.role_assignments (user_id, role, granted_by) values ($1, 'admin', 'test')`, [id]);
      return { id, email, token: await token(id) };
    },
    async request(method, path, o = {}) {
      const headers: Record<string, string> = { accept: "application/json", ...(o.headers ?? {}) };
      if (o.token) headers.authorization = `Bearer ${o.token}`;
      let body: string | FormData | undefined;
      if (o.form !== undefined) body = o.form;
      else if (o.rawBody !== undefined) body = o.rawBody;
      else if (o.body !== undefined) {
        body = JSON.stringify(o.body);
        headers["content-type"] = "application/json";
      }
      const res = await fetch(`${baseUrl}${path}`, { method, headers, body });
      const text = await res.text();
      let parsed: ApiBody = {};
      try {
        parsed = text ? (JSON.parse(text) as ApiBody) : {};
      } catch {
        parsed = {};
      }
      return { status: res.status, body: parsed, headers: res.headers, text };
    },
    async asUserSql(userId, query) {
      const c = new pg.Client({ connectionString: API_URL(dbName) });
      await c.connect();
      try {
        await c.query("begin");
        await c.query(`select set_config('request.jwt.claims', $1, true), set_config('role', 'authenticated', true)`, [JSON.stringify({ sub: userId, role: "authenticated" })]);
        const r = await c.query(query);
        await c.query("rollback");
        return r.rows as Record<string, number | string | null>[];
      } finally {
        await c.end();
      }
    },
    async close() {
      await app.close();
      await sql.end();
      const admin = new pg.Client({ connectionString: ADMIN_URL("postgres") });
      await admin.connect();
      await admin.query(`drop database if exists ${dbName} with (force)`);
      await admin.end();
    },
  };
}
