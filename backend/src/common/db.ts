import { Inject, Injectable, OnModuleDestroy } from "@nestjs/common";
import { PrismaPg } from "@prisma/adapter-pg";
import { Prisma, PrismaClient } from "../generated/prisma/client.js";
import { APP_CONFIG, type AppConfig } from "./config.js";

export type Tx = Prisma.TransactionClient;

/**
 * Database access.
 * - `system`: the least-privilege `beevo_api` role (RLS policy `system_all`). Used by webhooks, admin
 *   and server-only bookkeeping, always with explicit scoping in code.
 * - `asUser(userId, fn)`: a short transaction that switches to the `authenticated` role with the user's
 *   claims, so PostgreSQL RLS enforces tenant isolation in addition to the code-level filters.
 * Never hold a transaction open across an external (Meta/Dodo/Resend/Supabase) call.
 */
@Injectable()
export class Db implements OnModuleDestroy {
  readonly system: PrismaClient;

  constructor(@Inject(APP_CONFIG) config: AppConfig) {
    const adapter = new PrismaPg({ connectionString: config.databaseUrl, max: config.dbPoolMax, idleTimeoutMillis: 10_000, connectionTimeoutMillis: 5_000 });
    this.system = new PrismaClient({ adapter });
  }

  async asUser<T>(userId: string, fn: (tx: Tx) => Promise<T>, opts: { timeoutMs?: number } = {}): Promise<T> {
    return this.system.$transaction(
      async (tx) => {
        const claims = JSON.stringify({ sub: userId, role: "authenticated" });
        await tx.$executeRaw`select set_config('request.jwt.claims', ${claims}, true), set_config('role', 'authenticated', true)`;
        return fn(tx);
      },
      { timeout: opts.timeoutMs ?? 10_000, maxWait: 5_000 },
    );
  }

  /** Short system transaction (e.g. usage reservation). */
  async tx<T>(fn: (tx: Tx) => Promise<T>, opts: { timeoutMs?: number; isolation?: Prisma.TransactionIsolationLevel } = {}): Promise<T> {
    return this.system.$transaction(fn, { timeout: opts.timeoutMs ?? 10_000, maxWait: 5_000, isolationLevel: opts.isolation });
  }

  async ping(): Promise<number> {
    const started = Date.now();
    await this.system.$queryRaw`select 1`;
    return Date.now() - started;
  }

  async onModuleDestroy() {
    await this.system.$disconnect();
  }
}

/** True when a Prisma error is a unique-constraint violation. */
export function isUniqueViolation(e: unknown): boolean {
  return e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2002";
}

/** Extracts the overlap-guard trigger error (SQLSTATE 23P01, message automation_conflict). */
export function overlapConflictId(e: unknown): string | null {
  const text = e instanceof Error ? e.message : "";
  if (!text.includes("automation_conflict")) return null;
  const m = /([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})/i.exec(text);
  return m ? m[1] : "";
}
