import { CanActivate, createParamDecorator, ExecutionContext, Inject, Injectable, SetMetadata } from "@nestjs/common";
import { Reflector } from "@nestjs/core";
import type { Request } from "express";
import { createRemoteJWKSet, jwtVerify, type JWTPayload, type JWTVerifyGetKey } from "jose";
import { APP_CONFIG, type AppConfig } from "./config.js";
import { requestContext } from "./context.js";
import { Db } from "./db.js";
import { AuditService } from "./audit.js";
import { ApiError, Errors } from "./errors.js";

export interface AuthUser {
  id: string;
  email: string;
  role: "customer" | "admin";
  status: "active" | "suspended" | "deletion_scheduled";
  emailVerified: boolean;
  name: string | null;
  /** Supabase Authenticator Assurance Level: aal2 = MFA used in this session. */
  aal: "aal1" | "aal2";
  sessionId: string | null;
  /** Raw bearer token, kept only in memory for calls that must re-check with Supabase (getUser). */
  accessToken: string;
}

export type AuthedRequest = Request & { user?: AuthUser; rawBody?: Buffer };

export const IS_PUBLIC = "beevo:public";
export const ADMIN_ONLY = "beevo:admin";
export const ALLOW_SUSPENDED = "beevo:allow-suspended";
/** No bearer token required (public pages, webhooks, health). */
export const Public = () => SetMetadata(IS_PUBLIC, true);
/** Admin role required (from app.role_assignments). */
export const AdminOnly = () => SetMetadata(ADMIN_ONLY, true);
/** Suspended customers may still call this (read their data, export, delete, contact support). */
export const AllowSuspended = () => SetMetadata(ALLOW_SUSPENDED, true);

export const CurrentUser = createParamDecorator((_: unknown, ctx: ExecutionContext): AuthUser => {
  const user = ctx.switchToHttp().getRequest<AuthedRequest>().user;
  if (!user) throw Errors.unauthorized();
  return user;
});

export const JWT_KEY_SOURCE = Symbol("JWT_KEY_SOURCE");

/** Supabase JWKS (asymmetric signing keys). Cached and rotated by jose. */
export function supabaseKeySource(config: AppConfig): JWTVerifyGetKey {
  return createRemoteJWKSet(new URL(config.supabase.jwksUrl), { cooldownDuration: 30_000, cacheMaxAge: 10 * 60_000, timeoutDuration: 5_000 });
}

@Injectable()
export class TokenVerifier {
  constructor(
    @Inject(APP_CONFIG) private readonly config: AppConfig,
    @Inject(JWT_KEY_SOURCE) private readonly keys: JWTVerifyGetKey,
  ) {}

  async verify(token: string): Promise<JWTPayload & { sub: string }> {
    try {
      const { payload } = await jwtVerify(token, this.keys, {
        issuer: this.config.supabase.issuer,
        audience: "authenticated",
        algorithms: ["ES256", "RS256", "EdDSA"],
        clockTolerance: 5,
        requiredClaims: ["sub", "exp"],
      });
      if (typeof payload.sub !== "string" || payload.role !== "authenticated") throw new Error("bad claims");
      return payload as JWTPayload & { sub: string };
    } catch {
      throw Errors.unauthorized();
    }
  }
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * Global guard: every route needs a valid Supabase access token unless marked @Public().
 * Role and status come from the database, never from the token's user_metadata.
 */
@Injectable()
export class AuthGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly verifier: TokenVerifier,
    private readonly db: Db,
    private readonly audit: AuditService,
  ) {}

  async canActivate(ctx: ExecutionContext): Promise<boolean> {
    const targets = [ctx.getHandler(), ctx.getClass()];
    if (this.reflector.getAllAndOverride<boolean>(IS_PUBLIC, targets)) return true;
    const req = ctx.switchToHttp().getRequest<AuthedRequest>();
    const header = req.headers.authorization ?? "";
    const match = /^Bearer ([A-Za-z0-9._-]+)$/.exec(header);
    if (!match) throw Errors.unauthorized();
    const claims = await this.verifier.verify(match[1]);
    if (!UUID.test(claims.sub)) throw Errors.unauthorized();

    const profile = await this.db.system.profile.findUnique({ where: { id: claims.sub }, include: { role: true } });
    if (!profile) throw Errors.unauthorized("Your account isn’t available. Please sign in again.");
    const user: AuthUser = {
      id: profile.id,
      email: profile.email,
      role: profile.role?.role === "admin" ? "admin" : "customer",
      status: profile.status,
      emailVerified: profile.emailVerified,
      name: profile.name,
      aal: claims.aal === "aal2" ? "aal2" : "aal1",
      sessionId: typeof claims.session_id === "string" ? claims.session_id : null,
      accessToken: match[1],
    };
    req.user = user;
    const store = requestContext.getStore();
    if (store) store.userId = user.id;

    if (this.reflector.getAllAndOverride<boolean>(ADMIN_ONLY, targets)) {
      if (user.role !== "admin") {
        await this.audit.record({
          actor: { type: "customer", id: user.id, email: user.email, name: user.name },
          action: "admin.access_denied",
          target: { type: "admin", id: req.path.slice(0, 200) },
          subjectUserId: user.id,
          result: "denied",
          metadata: { method: req.method },
        });
        throw new ApiError(403, "admin_required", "This area is for Beevo staff only.");
      }
      return true;
    }
    if (user.status === "suspended" && !this.reflector.getAllAndOverride<boolean>(ALLOW_SUSPENDED, targets)) {
      throw new ApiError(403, "account_suspended", "Your account is suspended. Contact support to restore access.");
    }
    // Activity timestamp at most once per hour (one cheap conditional UPDATE).
    if (!profile.lastActiveAt || Date.now() - profile.lastActiveAt.getTime() > 3_600_000) {
      await this.db.system.profile.updateMany({ where: { id: user.id }, data: { lastActiveAt: new Date() } });
    }
    return true;
  }
}
