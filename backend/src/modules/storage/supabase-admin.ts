/**
 * Supabase Auth Admin + Storage over REST with the server-only secret key (never sent to the browser).
 * Uses the injectable fetch, with timeouts; always called outside database transactions.
 * Buckets are private; only this server reads or writes objects (no storage policies for `authenticated`).
 */
import { Global, Inject, Injectable, Module } from "@nestjs/common";
import { APP_CONFIG, type AppConfig } from "../../common/config.js";
import { Errors } from "../../common/errors.js";
import { fetchWithTimeout, HTTP_FETCH, type FetchLike } from "../../common/http-client.js";
import { log } from "../../common/logger.js";

export type Bucket = "exports" | "evidence";
const TIMEOUT_MS = 15_000;

@Injectable()
export class SupabaseAdmin {
  constructor(
    @Inject(APP_CONFIG) private readonly config: AppConfig,
    @Inject(HTTP_FETCH) private readonly http: FetchLike,
  ) {}

  private get key(): string {
    const k = this.config.supabase.secretKey;
    if (!k) throw Errors.notConfigured("supabase_admin");
    return k;
  }

  bucket(b: Bucket): string {
    return `${this.config.supabase.storageBucketPrefix}-${b}`;
  }

  private async call(method: string, path: string, init: { body?: string | Uint8Array; headers?: Record<string, string>; bearer?: string } = {}): Promise<Response> {
    try {
      return await fetchWithTimeout(this.http, `${this.config.supabase.url}${path}`, { method, body: init.body, headers: { apikey: this.key, authorization: `Bearer ${init.bearer ?? this.key}`, ...(init.headers ?? {}) } }, TIMEOUT_MS);
    } catch (e) {
      log.warn("supabase.request_failed", { path: path.split("/").slice(0, 4).join("/"), error: e instanceof Error ? e.message : String(e) });
      throw Errors.unavailable("supabase");
    }
  }

  /** Re-checks a session with Supabase Auth (used before high-risk actions such as account deletion). */
  async getUser(accessToken: string): Promise<{ id: string; email: string | null } | null> {
    const res = await this.call("GET", "/auth/v1/user", { bearer: accessToken });
    if (res.status === 401 || res.status === 403) return null;
    if (!res.ok) throw Errors.unavailable("supabase");
    const u = (await res.json()) as { id?: string; email?: string | null };
    return u.id ? { id: u.id, email: u.email ?? null } : null;
  }

  async deleteUser(userId: string): Promise<void> {
    const res = await this.call("DELETE", `/auth/v1/admin/users/${encodeURIComponent(userId)}`);
    if (res.status === 404) return; // already gone
    if (!res.ok) {
      log.error("supabase.delete_user_failed", { status: res.status });
      throw Errors.unavailable("supabase", "We couldn’t delete your sign-in yet. Nothing else was changed; please try again.");
    }
  }

  /** Re-sends the signup confirmation email (admin "resend verification"). */
  async resendVerification(email: string): Promise<void> {
    const res = await this.call("POST", "/auth/v1/resend", { body: JSON.stringify({ type: "signup", email }), headers: { "content-type": "application/json" } });
    if (res.status === 429) throw Errors.rateLimited(60);
    if (!res.ok) {
      log.warn("supabase.resend_failed", { status: res.status });
      throw Errors.unavailable("supabase", "Supabase didn’t accept the request. Nothing was sent; please try again.");
    }
  }

  /** Health check: the bucket exists and the service key can read it. */
  async bucketReachable(bucket: Bucket): Promise<{ ok: boolean; status: number }> {
    const res = await this.call("GET", `/storage/v1/bucket/${this.bucket(bucket)}`);
    return { ok: res.ok, status: res.status };
  }

  async upload(bucket: Bucket, path: string, body: Buffer, contentType: string): Promise<void> {
    const res = await this.call("POST", `/storage/v1/object/${this.bucket(bucket)}/${path}`, { body: new Uint8Array(body), headers: { "content-type": contentType, "x-upsert": "true", "cache-control": "no-store" } });
    if (!res.ok) {
      log.error("storage.upload_failed", { status: res.status, bucket });
      throw Errors.unavailable("supabase_storage", "We couldn’t store the file. Please try again.");
    }
  }

  async download(bucket: Bucket, path: string): Promise<{ body: Buffer; contentType: string } | null> {
    const res = await this.call("GET", `/storage/v1/object/authenticated/${this.bucket(bucket)}/${path}`);
    if (res.status === 404 || res.status === 400) return null;
    if (!res.ok) throw Errors.unavailable("supabase_storage");
    return { body: Buffer.from(await res.arrayBuffer()), contentType: res.headers.get("content-type") ?? "application/octet-stream" };
  }

  /** Short-lived signed URL for viewing a private object (admin evidence, portraits). */
  async signedUrl(bucket: Bucket, path: string, expiresIn = 300): Promise<string | null> {
    const res = await this.call("POST", `/storage/v1/object/sign/${this.bucket(bucket)}/${path}`, { body: JSON.stringify({ expiresIn }), headers: { "content-type": "application/json" } });
    if (!res.ok) return null;
    const j = (await res.json()) as { signedURL?: string };
    return j.signedURL ? `${this.config.supabase.url}/storage/v1${j.signedURL.startsWith("/") ? "" : "/"}${j.signedURL}` : null;
  }

  async remove(bucket: Bucket, paths: string[]): Promise<void> {
    if (!paths.length) return;
    const res = await this.call("DELETE", `/storage/v1/object/${this.bucket(bucket)}`, { body: JSON.stringify({ prefixes: paths }), headers: { "content-type": "application/json" } });
    if (!res.ok && res.status !== 404) {
      log.error("storage.remove_failed", { status: res.status, bucket });
      throw Errors.unavailable("supabase_storage");
    }
  }
}

@Global()
@Module({ providers: [SupabaseAdmin], exports: [SupabaseAdmin] })
export class StorageModule {}
